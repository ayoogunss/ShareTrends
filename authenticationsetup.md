# Cashier Authentication Setup

Use this guide to create a cashier login account and test it locally. Run the
commands in **PowerShell**, from the repository root (the folder containing
`package.json`). Account creation writes to the database configured in `.env`.

## 1. Install dependencies

```powershell
npm ci
npm --prefix client ci --include=dev
```

Do not commit `node_modules` or `.env`.

## 2. Configure your local environment

Set your database connection variables in `.env`:

```dotenv
PSQL_USER=your_database_user
PSQL_HOST=your_database_host
PSQL_DATABASE=your_database_name
PSQL_PASSWORD=your_database_password
PSQL_PORT=5432
```

Use the actual connection details supplied by your team. Generate a session secret:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Copy the generated value into `.env`:

```dotenv
SESSION_SECRET=paste_the_generated_value_here
```

The secret must contain at least 32 characters. Keep it private and stable across
restarts. For local HTTP testing, leave `NODE_ENV` unset or set it to `development`.

## 3. Create the authentication tables

```powershell
npm run auth:setup
```

Expected output:

```text
Authentication tables are ready.
```

This creates `staff_accounts` and `staff_sessions` if they do not already exist.
The database must already contain the project's `cashiers` table, and your
database user needs permission to create the authentication tables.

## 4. Find the cashier's ID

Each login must be linked to an existing cashier. In your PostgreSQL query tool,
run:

```sql
SELECT cashier_id, cashier_name
FROM cashiers
ORDER BY cashier_id;
```

Choose the ID belonging to the employee who will use the account. The example
below uses `2`; replace it with the correct ID. This setup command creates a login
account, not a new employee record.

## 5. Create a cashier account

Run this example in PowerShell:

```powershell
$credential = Get-Credential -UserName "cashier1" -Message "Choose a password of at least 15 characters"
$env:CASHIER_INITIAL_PASSWORD = $credential.GetNetworkCredential().Password
try { npm run auth:create-cashier -- cashier1 2 }
finally { Remove-Item Env:CASHIER_INITIAL_PASSWORD }
```

- Replace `cashier1` in both places with your chosen username.
- Replace `2` with the existing employee's cashier ID.
- Enter a unique password of **15 to 1024 characters** in the credential prompt.
- Usernames must contain 3 to 100 letters, numbers, periods, underscores, or
  hyphens. They are stored in lowercase.

The username passed after `--` determines the account name. Changing the username
only inside the credential prompt does not change the account being created.

Expected output:

```text
Cashier account created.
```

`cashier1` is the **username**, not the password. Sign in using the password you
entered in the prompt. The script stores an Argon2id password hash and removes the
temporary password environment variable afterward. Do not save the account
password in source files or commit it to Git.

Each username and cashier ID can have only one account. If teammates connect to
the same database, accounts created there are shared database records; do not
recreate an account that already exists. This command does not reset passwords.

## 6. Test the React login

Build the React app and start Express:

```powershell
npm run build
npm start
```

Open **http://localhost:3000/cashier**. You should be redirected to the React login
page. Enter the username and password from step 5.

Verify that:

1. An incorrect password shows an error.
2. Correct credentials open the cashier interface with the employee's name.
3. Refreshing the page keeps you signed in.
4. Clicking **Sign out** makes `/cashier` require login again.

The built React app does not require a separate server on port 5173. If you
previously enabled `VITE_DEV_SERVER`, remove it from `.env` or the terminal
environment before using built mode.

For live React updates instead, run `npm --prefix client run dev` in one terminal.
In another PowerShell terminal, run:

```powershell
$env:VITE_DEV_SERVER = 'true'
npm start
```

Continue testing at **http://localhost:3000/cashier** with both servers running.
Press **Ctrl+C** in each terminal to stop them.

Clicking **Charge** creates a real order in the configured database. Use a test
database if you want to verify checkout without changing shared order data.

## Troubleshooting

| Message or problem | What to check |
| --- | --- |
| Password requirements message during account creation | Choose a password of at least 15 characters and use a valid username and cashier ID. |
| Account creation failed | Confirm the cashier ID exists, the username and cashier ID do not already have an account, and `auth:setup` completed successfully. |
| Invalid username or password | Use the username passed to the command and the password entered in the prompt. Confirm account creation printed its success message and the app uses the same database. |
| `SESSION_SECRET` error | Add a random secret of at least 32 characters to `.env`, then restart Express. |
| Too many login attempts | Wait 15 minutes before trying again. |
| Missing React build | Run `npm run build` before `npm start`, or use the live Vite workflow above. |

For Render, configure `SESSION_SECRET` and the database variables in the service's
environment settings; your local `.env` is not uploaded. The deployed database
also needs the authentication tables and a provisioned cashier account.

## Manager accounts

Manager authentication uses the same tables, session secret, and React login page
as cashier authentication. Existing cashier accounts cannot access manager data
or manager actions. Manager accounts do not gain cashier checkout access.

After completing the dependency, `.env`, and `npm run auth:setup` steps above,
create a manager account in PowerShell:

```powershell
$credential = Get-Credential -UserName "manager1" -Message "Choose a unique password of at least 15 characters"
$env:MANAGER_INITIAL_PASSWORD = $credential.GetNetworkCredential().Password
try { npm run auth:create-manager -- manager1 }
finally { Remove-Item Env:MANAGER_INITIAL_PASSWORD }
```

Replace `manager1` in both places with the desired username. No cashier ID is
needed. This command creates a new account with the manager role; it does not
promote an existing cashier or reset an existing account's password. Account
creation is restricted to people with database access, not public signup.
The existing schema already supports managers, so no schema change is needed.

Run `npm run build` and `npm start`, then open **http://localhost:3000/manager**.
You should be redirected to the shared **Staff sign in** React page. Sign in with
the manager credentials to reach the manager dashboard. Check the signed-in
username and Sign out button. A cashier account should receive a 403 when trying
to access `/manager`; a signed-out browser should require login. Manager write
requests require the session's CSRF token, which the React interface supplies.
Disabling the account through `staff_accounts.active = FALSE` blocks its next
protected request. Use a test database when exercising inventory, employee, or
menu mutations. Account records must exist in the database used by the deployment.

## Google sign-in: step-by-step setup

Google sign-in is available alongside the existing password login. The approved
reviewer account is configured through `REVIEWER_EMAIL` and receives cashier and manager
permissions. There is no public staff signup. Google authenticates the identity;
the database controls access. The setup commands below must be run against the
same database the app uses. They are not run automatically during deployment.

### Step 1: install the updated code and migrate

```powershell
npm ci
npm --prefix client ci --include=dev
npm run auth:setup
npm run auth:setup-google
```

The Google migration adds `additional_permissions` to staff accounts and creates
`google_staff_identities`. Existing accounts retain their original role. Run the
migration before starting this version, including on the deployed database.

### Step 2: approve the required reviewer

Find an existing cashier record not linked to another staff login, using your
PostgreSQL query tool:

```sql
SELECT c.cashier_id, c.cashier_name
FROM cashiers c
LEFT JOIN staff_accounts a ON a.cashier_id = c.cashier_id
WHERE a.id IS NULL
ORDER BY c.cashier_id;
```

Choose the appropriate employee/test record, then run the following, replacing
`123` with its actual ID:

```powershell
$env:REVIEWER_EMAIL = Read-Host "Enter the authorized reviewer email"
npm run auth:approve-reveille -- 123
```

This creates `google_reveille`, approves the address in `REVIEWER_EMAIL`, and grants
both permissions. It does not create or modify a cashier employee record. It
uses a random discarded password so the account is used through Google sign-in.
It does not change any other staff account. Rerunning it preserves an existing
approval, including its active/disabled state. A disabled account remains blocked.
If the selected ID is already linked to a staff account, choose another appropriate
record rather than overwriting the existing account.

### Step 3: configure Google Cloud

1. In Google Cloud Console, select/create the team's project and open Google Auth
   Platform (OAuth consent screen / credentials).
2. Configure the app branding and audience so an external Gmail account can sign
   in. If Google requires test users while the app is in Testing, add
   the same reviewer email there too. Google test-user access and this app's
   database approval are separate settings.
3. Create an OAuth client of type **Web application**.
4. Register these **Authorized redirect URIs**, replacing the deployed hostname:
   - `http://localhost:3000/auth/google/callback`
   - `https://YOUR-SERVICE.onrender.com/auth/google/callback`
5. Save the client ID and client secret privately. The app requests only `openid`,
   `email`, and `profile`; it does not request access to Gmail messages.

Official guidance: https://developers.google.com/identity/openid-connect/openid-connect

### Step 4: configure local environment variables

Add these to your local `.env` alongside the existing database variables and
`SESSION_SECRET`:

```dotenv
GOOGLE_CLIENT_ID=your_google_web_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
GOOGLE_CALLBACK_URL=http://localhost:3000/auth/google/callback
```

Do not commit `.env`, paste secrets into chat, or put the secret in React source.
The Google button is shown only when all three variables are configured. Restart
Express after changing environment variables.

### Step 5: test locally

```powershell
npm run build
npm start
```

Open **http://localhost:3000/login**, click **Sign in with Google**, and authenticate
as the approved account. After the first successful login, its stable Google user
ID is linked to the account. The app then opens `/staff`, with **Open Cashier** and
**Open Manager**. Each protected backend endpoint still checks permissions.
Use the existing live Vite workflow if desired, but enter through port **3000**
for OAuth so the registered callback and Express session stay consistent.

Also test an unapproved Google account: it must be denied. Verify sign-out,
password login for existing staff, and cashier-only/manager-only restrictions.
Signing in with Google does not give an unapproved user staff privileges.

### Step 6: configure Render

Use the same Google client ID and secret in the service's environment settings,
but set `GOOGLE_CALLBACK_URL` to the exact registered **HTTPS** callback URL for
that service. Keep `NODE_ENV=production` and the existing session secret/database
settings. Apply steps 1–2 to the deployed database if it differs from your local
one. Build with frontend dev dependencies installed, for example:

```text
npm ci && npm --prefix client ci --include=dev && npm run build
```

Start command: `npm start`. A redirect URI mismatch means the configured callback
and the Google Console entry do not match exactly. An approved email must be
verified by Google; the app never trusts an email typed into a form as proof.

Automated checks (`npm test`, `npm run test:client`, `npm run build`) use mocked
Google responses. A real Google login still needs the Cloud configuration and
manual test above; automated checks do not sign into the reviewer account.
