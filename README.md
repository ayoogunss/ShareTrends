# ShareTrends

ShareTrends is a point-of-sale and inventory system for a bubble tea shop. Customers customize drinks at a self-service kiosk, cashiers take orders, and managers track inventory and sales.

[Try the customer kiosk](https://squad-24-project-3.onrender.com/kiosk) · [Team development](#team-development) · [My contributions](#my-contributions) · [Local setup](#setup-after-cloning-the-repository)

## Customer kiosk

Choose **Continue as Guest**, enter a name and select **Milk Series**. Pick a drink, add a topping and check how the price changes in the cart. You can explore the flow without placing an order.

![The live ShareTrends kiosk showing milk teas, a customized drink in the cart and the total with tax](docs/kiosk.png)

<details>
<summary>See the five drink customization options</summary>

Customers can adjust ice, sugar, temperature, cup size and toppings. The kiosk shows the extra charge for each topping before the customer adds the drink to the cart.

<img src="docs/customization.png" alt="Milk tea customization with ice, sugar, temperature, size and topping controls" width="500">

</details>

## Team development

Our four-person team, **Squad 24**, built ShareTrends over three sprints in Texas A&M’s CSCE 331 course. We used GitHub Projects to assign issues, estimate work and track dependencies. We integrated changes through feature branches and pull requests.

The public repository started as a snapshot. The original private repository recorded **131 commits**. The screenshots below show the course repository and project board. They are cropped to focus on the work, with teammates’ names, avatars and private links omitted.

<details>
<summary>Original repository and releases</summary>

The original main branch shows 131 commits. GitHub also lists 24 branches, three tags, three releases and four contributors at the time of capture.

![Private course repository overview showing the main branch, 24 branches, three tags and 131 commits](docs/team/repository.png)

![GitHub sidebar showing three releases, Sprint 3 as the latest release and four contributors](docs/team/releases.png)

</details>

<details>
<summary>Sprint planning and backlog</summary>

These two views show the same six Sprint 1 tasks. The team tracked the project setup, PostgreSQL connection, API endpoints and deployment alongside their estimates and dependencies.

![GitHub Projects backlog with six completed tasks and their priorities](docs/team/sprint-planning.png)

![The same six rows in order, showing priorities, estimates, dependencies and the Sprint 1 assignment](docs/team/planning-columns.png)

</details>

## My contributions

I’m [@ayoogunss](https://github.com/ayoogunss). I opened **10 pull requests** that merged into the original main branch. My work spanned all three interfaces.

| Area | What I contributed | Explore the code |
| --- | --- | --- |
| Customer kiosk | Built the React kiosk, connected the menu to PostgreSQL, and added drink search, customization and keyboard navigation. | [Kiosk UI](client/src/pages/KioskPage.jsx) · [Order service](services/createKioskOrder.js) |
| Cashier checkout | Added custom drinks to checkout and a control to increase cart quantities. | [Cashier UI](client/src/pages/CashierPage.jsx) · [Checkout](services/createOrder.js) |
| Manager dashboard | Organized features into tabs and fixed order trend reporting. | [Dashboard](client/src/pages/ManagerPage.jsx) · [Order trends query](database/getOrderTrends.js) |

<details>
<summary>My assignments and the checkout handoff</summary>

I connected the kiosk to the order API (issue 36). The board lists the next steps separately. A teammate handled updates to sales reports and inventory (37) and the order confirmation screen (38).

![Kiosk tasks assigned to ayoogunss, followed by the reporting and confirmation tasks assigned to a teammate](docs/team/kiosk-handoff.png)

When the team moved to React, we split the work by interface. I integrated React into the customer kiosk (53) and added customer check-in (55). Other team members handled the shared setup, cashier screen, manager dashboard and portal.

![React tasks for four interfaces, with customer kiosk integration and check-in assigned to ayoogunss](docs/team/react-tasks.png)

</details>

<details>
<summary>Commit and pull request history</summary>

GitHub attributes 30 commits on the original main branch to my account, including 17 non-merge commits and 13 merges. These two reports were generated from Git and GitHub records. The [text version and counting details](docs/HISTORY.md) explain how the private history relates to this public snapshot.

![17 non-merge commits by ayoogunss](docs/commits.png)

![10 pull requests opened by ayoogunss and merged into the original main branch](docs/pull-requests.png)

</details>

## Technology Stack

-   **Frontend UI:** React, JavaScript, JSX, HTML, and CSS
-   **Page templates:** EJS
-   **Frontend build tool:** Vite
-   **Backend:** Node.js and Express.js
-   **Database:** PostgreSQL
-   **Database driver:** `pg`
-   **Environment configuration:** `dotenv`

## Application Architecture

The application uses EJS to render each page's initial HTML shell. React
mounts inside that page and renders the interactive interface. React
communicates with the Express backend through HTTP requests.

``` text
Browser requests a page
        |
        v
Express route
        |
        v
Controller calls res.render(...)
        |
        v
EJS template returns the page shell
        |
        v
React mounts inside the EJS page
        |
        | HTTP requests using fetch()
        v
Express API routes
        |
        v
Controllers
        |
        v
Services (when an operation needs multiple steps)
        |
        v
Database modules
        |
        v
PostgreSQL
```

### EJS

EJS is the server-side template engine. Each EJS file provides the
initial HTML document, page title, shared page elements, stylesheet
references, and a root element where React mounts.

EJS can also display server-provided data when needed. In this project,
React is responsible for most interactive page content.

### React

React renders and manages the interactive user interface inside the EJS
page. It is used for the four application pages:

-   **Portal Hub:** Navigation to the Cashier Screen, Manager Dashboard,
    and Customer Kiosk.
-   **Cashier Screen:** Cashier order entry, cart management, and
    checkout interface.
-   **Manager Dashboard:** Inventory, menu, employee, and reporting
    interface.
-   **Customer Kiosk:** Customer-facing menu selection and ordering
    interface.

React state manages temporary interface information such as cart
contents, selected categories, form values, and loading indicators.
React sends requests to Express when it needs database information or
wants to make a change.

### Backend

Express receives requests and passes them through the backend layers:

-   **Routes** define the available URLs and HTTP methods.
-   **Controllers** validate request data, call the appropriate database
    function or service, and return an HTTP response.
-   **Services** coordinate operations that require multiple steps or
    shared business rules.
-   **Database modules** contain PostgreSQL queries. Each database
    operation can have its own JavaScript file.
-   **PostgreSQL** stores the application's persistent data.

React must never connect directly to PostgreSQL. Database credentials
and SQL operations stay on the server.

### Example: Processing an Order

``` text
Cashier clicks Charge
        |
        v
React sends POST /api/orders
        |
        v
Express API route
        |
        v
Order controller
        |
        v
services/createOrder.js
        |
        +--> Retrieve current menu prices
        +--> Calculate authoritative totals
        +--> Insert the order
        +--> Insert order items
        +--> Deduct inventory
        |
        v
PostgreSQL transaction commits or rolls back
        |
        v
Express returns a response to React
        |
        v
React displays the result
```

The browser may calculate totals for display, but the server must verify
prices and calculate the authoritative order total. Checkout operations
that make multiple database changes should use one PostgreSQL
transaction so all changes succeed together or are rolled back together.

## Repository Structure

``` text
ShareTrends/
|
|-- client/                              # React source code and Vite build setup
|   |-- package.json                     # Frontend dependencies and scripts
|   |-- vite.config.js                   # Builds React into the backend public directory
|   `-- src/
|       |-- main.jsx                     # Mounts the correct React page
|       |-- App.jsx                      # Selects the page to render
|       |-- pages/                       # React page components
|       |   |-- PortalPage.jsx
|       |   |-- CashierPage.jsx
|       |   |-- ManagerPage.jsx
|       |   `-- KioskPage.jsx
|       |-- components/                  # Reusable interface components
|       |-- api/                         # Functions that call Express API endpoints
|       |-- styles/                      # React application CSS
|       |-- hooks/                       # Not essential right now
|       |-- reducers/                    # Not essential right now
|       |-- utils/                       # Not essential right now
|       `-- assets/                      # Not essential right now
|
|-- views/                               # EJS page templates
|   |-- hub.ejs                          # Portal Hub HTML shell
|   |-- cashier.ejs                      # Cashier HTML shell
|   |-- manager.ejs                      # Manager HTML shell
|   `-- kiosk.ejs                        # Customer Kiosk HTML shell
|
|-- public/                              # Files served directly by Express
|   |-- css/                             # CSS files used by EJS page shells
|   |-- images/                          # Public images
|   `-- react/                           # Compiled React assets generated by Vite
|
|-- routes/                              # Express page and API route definitions
|-- controllers/                         # Express request handlers
|-- services/                            # Multi-step business operations
|-- database/                            # PostgreSQL connection and query modules
|   |-- db.js                            # Shared PostgreSQL connection pool
|   `-- [one file per database operation]
|-- tests/                               # Backend and service tests
|-- app.js                               # Configures and starts the Express application
|-- package.json                         # Backend dependencies and scripts
|-- package-lock.json                    # Locked backend dependency versions
|-- .env                                 # Local server and database configuration; never commit
|-- .gitignore                           # Files and folders excluded from Git
`-- README.md                            # Project setup and architecture guide
```

The optional React folders can be added when the project needs them:

-   `hooks/` can hold custom React hooks when the same stateful behavior
    is reused across components.
-   `reducers/` can organize complicated state updates, such as a cart
    with several actions. Start with `useState` when it is sufficient.
-   `utils/` can hold reusable browser-safe helper functions, such as
    currency formatting or date formatting.
-   `assets/` can hold images and other files imported directly by React
    components.

## How the Frontend Is Organized

### `views/` --- EJS templates

Each EJS file provides the HTML shell for one page. It includes a React
mounting element and loads the compiled React JavaScript file.

For example, `views/kiosk.ejs` can contain:

``` html
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Customer Kiosk</title>
    <link rel="stylesheet" href="/css/kiosk.css">
</head>
<body>
    <div id="root"></div>
    <a href="/">Return to Portal Hub</a>
    <%- include('partials/reactAssets') %>
</body>
</html>
```

`main.jsx` mounts into `root`. `App.jsx` selects the React page from the
URL path. Cashier and Portal use the shared EJS asset partial; other screens
can adopt it as they migrate. In built mode the partial reads Vite's manifest
to load the generated JavaScript and CSS filenames.

### `client/src/main.jsx`

Creates the React root and renders the correct page inside the mounting
element provided by EJS.

### `client/src/App.jsx`

Selects the page component based on the URL path.

### `client/src/pages/`

Contains the four complete React page components:

-   `PortalPage.jsx`
-   `CashierPage.jsx`
-   `ManagerPage.jsx`
-   `KioskPage.jsx`

Each page brings together the components needed for that screen and
manages page-level data loading.

### `client/src/components/`

Contains reusable interface pieces. For example, a menu item card or
cart component can be shared by the Cashier Screen and Customer Kiosk.

Create separate component files when an interface element is reused or
when separating it makes a page easier to understand. A component does
not need its own file just because it is small.

### `client/src/api/`

Contains frontend functions that communicate with Express using
`fetch()`. Keeping requests in one place avoids scattering request
details throughout the React components.

Example:

``` javascript
export async function getMenuItems() {
    const response = await fetch('/api/menu-items');

    if (!response.ok) {
        throw new Error('Unable to load menu items.');
    }

    return response.json();
}
```

### `client/src/styles/` and `public/css/`

`client/src/styles/` contains CSS associated with the React frontend.
`public/css/` contains CSS files that EJS templates can reference
directly. Keep styles in the appropriate location and avoid maintaining
duplicate rules for the same elements.

## How the Backend Is Organized

### `routes/`

Defines the HTTP methods and URLs that the browser can request. Page
routes render EJS templates. API routes pass requests to controller
functions.

Example page routes:

``` text
GET /          -> render the Portal Hub
GET /cashier   -> render the Cashier page
GET /manager   -> render the Manager page
GET /kiosk     -> render the Customer Kiosk page
```

Example API endpoints:

``` text
GET     /api/menu-items
GET     /api/cashiers
POST    /api/orders
GET     /api/inventory
POST    /api/inventory
PATCH   /api/inventory/:id
GET     /api/employees
POST    /api/employees
PATCH   /api/employees/:id
DELETE  /api/employees/:id
GET     /api/reports/sales
```

### `controllers/`

A controller handles an incoming request. It should:

1.  Read and validate the request data.
2.  Call a service or database function.
3.  Choose the appropriate HTTP status.
4.  Return a response. Page controllers can use `res.render()`; API
    controllers generally return JSON.

Controllers should not contain large SQL queries or generate React
interface elements.

### `services/`

A service coordinates a task that requires multiple steps or shared
business rules.

For example, `services/createOrder.js` can coordinate checkout by
validating the order, retrieving current prices, inserting the order and
its items, deducting inventory, and managing the database transaction.

Not every request needs a service. A simple request to retrieve menu
items can call a database function directly from its controller.

### `database/`

Contains the PostgreSQL connection pool and database operations.

-   `db.js` creates and exports the shared connection pool.
-   Individual JavaScript files contain specific database operations,
    such as `getAllMenuItems.js`, `insertOrder.js`, or
    `deductInventory.js`.
-   Database functions can be reused by multiple controllers and
    services.

When a service uses a transaction, its database functions must use the
same PostgreSQL client for every query in that transaction.

### `app.js`

Configures Express, EJS, middleware, static-file handling, and route
registration. It also starts the backend server when the application is
run.

## Setup After Cloning the Repository

### 1. Install prerequisites

Install a current Node.js version supported by the Vite version in
`client/package.json`.

Check that Node.js and npm are installed:

``` powershell
node --version
npm --version
```

### 2. Install backend dependencies

From the repository root:

``` powershell
npm ci
```

This installs the backend dependencies using the versions recorded in
the root `package-lock.json`.

### 3. Install frontend dependencies

From the repository root:

``` powershell
cd client
npm ci
cd ..
```

The frontend and backend have separate `package.json` and lock files, so
install dependencies in both locations.

Do not commit either `node_modules/` directory.

### 4. Configure the environment

Create a root `.env` file using the database configuration provided to
the team. The backend expects the following variables:

``` dotenv
PSQL_USER=your_username
PSQL_HOST=your_host
PSQL_DATABASE=your_database
PSQL_PASSWORD=your_password
PSQL_PORT=5432
PORT=3000
```

Use the actual values supplied for the TAMU PostgreSQL database.

**Never commit `.env` or place database credentials in the React
frontend.** Variables exposed through Vite to browser code are visible
to users. Any server-only configuration, including a kiosk cashier ID if
the application uses one, must remain on the backend.

### 5. Build the React frontend

From the repository root:

``` powershell
cd client
npm run build
cd ..
```

Vite compiles the React source code into `public/react/`. The EJS
templates load the generated JavaScript from that public directory.

During development, rebuild the frontend after changing React source
files. A watch command can be used if configured in the frontend package
scripts.

### 6. Start the Express backend

Open a terminal at the repository root:

``` powershell
npm start
```

The backend normally runs at:

``` text
http://localhost:3000
```

Open the Portal Hub at `http://localhost:3000`. The page routes return
EJS templates, and those templates load the compiled React application.

## Available Commands

Run backend commands from the repository root.

  Command       Purpose
  ------------- -------------------------------------------------
  `npm start`   Start the Express backend
  `npm test`    Run backend tests, if configured
  `npm ci`      Install backend dependencies from the lock file

Run frontend commands from `client/`.

  -----------------------------------------------------------------------
  Command                             Purpose
  ----------------------------------- -----------------------------------
  `npm run build`                     Compile React into `public/react/`

  `npm run build -- --watch`          Rebuild React when source files
                                      change, if supported by the
                                      installed Vite version and project
                                      configuration

  `npm run lint`                      Check frontend JavaScript and JSX
                                      with ESLint, if configured
  -----------------------------------------------------------------------

## Important Project Rules

1.  EJS provides the initial HTML page shell; React renders the
    interactive page content inside the EJS mounting element.
2.  React communicates with the backend through HTTP requests. It never
    connects directly to PostgreSQL.
3.  Database credentials must stay in the backend `.env` file.
4.  The backend is responsible for validating submitted data and
    enforcing business rules.
5.  The server must calculate authoritative order prices and totals. Do
    not trust prices or totals submitted by the browser.
6.  Multi-step checkout operations must use a PostgreSQL transaction and
    the same database client for all queries in that transaction.
7.  Keep shared database operations reusable rather than duplicating SQL
    across Cashier, Manager, and Kiosk.
8.  Keep React components focused on the interface. Put API requests in
    `client/src/api/` and backend operations in their appropriate
    backend folders.
9.  Do not commit `.env` or `node_modules/`.

## Cashier authentication (React)

Cashier login and checkout now use React. Express protects `/cashier`,
`/cashier/menu`, and `/cashier/orders`; the order cashier ID always comes from the
signed-in account. Manager routes also require a manager account; kiosk access remains public. See `authenticationsetup.md` for cashier and manager account setup.

### One-time setup

1. Run `npm ci` and `npm --prefix client ci --include=dev`.
2. Generate a session secret with
   `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.
   Add the result as `SESSION_SECRET` in your local `.env` and the deployed service's
   environment settings. Keep it private and stable across restarts. Production
   requires `NODE_ENV=production` and HTTPS. Express trusts one proxy hop.
3. Run `npm run auth:setup` against the intended database. This creates
   `staff_accounts` and `staff_sessions` without modifying existing cashier rows.
   The database user must have permission to create these tables and their index.
4. Provision an account for an existing `cashiers.cashier_id`. In PowerShell:

   ```powershell
   $credential = Get-Credential -UserName "cashier1" -Message "Choose a unique password of at least 15 characters"
   $env:CASHIER_INITIAL_PASSWORD = $credential.GetNetworkCredential().Password
   try { npm run auth:create-cashier -- cashier1 2 }
   finally { Remove-Item Env:CASHIER_INITIAL_PASSWORD }
   ```

   Replace `2` with the employee's actual cashier ID. The command stores an
   Argon2id hash; the password is not passed as a command-line argument. Accounts
   must be provisioned by someone with database access; there is no public signup.
   There are no default credentials. To disable an account, set its `active` field
   to `FALSE` in `staff_accounts`; authorization checks this on each request.

### Run and test

For built React assets, run `npm run build`, then `npm start`, and visit
`http://localhost:3000/cashier`. It should redirect to `/login`. This build mode
covers the cashier and login pages; existing manager/hub asset loading is unchanged.

For live React editing, run `npm --prefix client run dev` in a separate terminal.
Set `$env:VITE_DEV_SERVER = 'true'` in the Express terminal before `npm start`.
Visit `http://localhost:3000/cashier`. Both servers must run. Remove the variable
with `Remove-Item Env:VITE_DEV_SERVER` to return to built assets.

Verify invalid credentials fail, valid credentials show the signed-in cashier,
menu items can be added/removed, and Sign out blocks cashier access again.
Submitting Charge writes a real order, so use a designated test database for checkout.
An incognito request to `/cashier/menu` must return 401.
Run `npm test` for authentication and order-service tests with mocked database
access, and `npm run build` to compile the React application.

Sessions expire after eight hours, use HttpOnly/SameSite cookies, and are stored
in PostgreSQL. Login rotates the session ID; POST requests require a CSRF token.
Ten login attempts per IP are allowed per 15 minutes. The limiter is per process;
use a shared limiter store if deploying multiple application instances.
The frontend never receives password hashes or chooses an order's cashier ID.

## Menu item retirement

Before running this version, add the active flag to the menu table in each
database used by the app:

```powershell
npm run menu:setup
npm run build
```

Managers can retire and restore menu items without deleting their recipes or sales history.
Retired items remain visible in Menu Management but cannot appear in the cashier
or customer kiosk and cannot be submitted from a stale browser session.

## Cashier order cancellation

Before running this version, apply the additive migration to the database used
by the app (local and deployed databases as applicable):

```powershell
npm run orders:setup
npm run build
npm start
```

Run `npm run auth:setup` first if authentication has not been configured. The new
`cashier_order_tracking` table records the authenticated account, placement time,
exact inventory deductions, and cancellation audit details. The migration leaves
existing orders intact. Only cashier orders placed after this feature is enabled
have snapshots and can be cancelled. Kiosk orders are not eligible.

After placing an order, use **Recent orders** below the cashier interface. It
shows up to 100 of your orders from the last 24 hours and survives page refreshes.
Click **Cancel order #...**, then confirm. Only the original account can cancel,
and the server requires the request to pass its time check strictly before five
minutes have elapsed. The countdown uses server time; the server makes the final
decision. Refresh orders to reconcile after a connection error. Repeated requests
for an already cancelled order succeed without restoring inventory again.

Cancellation retains the original order and its line items, records who cancelled
it and when, restores the saved inventory quantities in the same transaction, and
excludes it from the implemented manager sales-by-item report. There is no payment
processing or refund action. Preparation status is not tracked in this version:
all eligible cancellations restore ingredients, so this models unused ingredients
in the school project. There is no manager override after the five-minute deadline.

Test with a designated test database: place an order, refresh, cancel it within
five minutes, and confirm its Cancelled status and restored stock. Place another
order and let five minutes elapse; cancellation should be unavailable. Another
cashier must not see or cancel your orders. Automated checks: `npm test` and
`npm run test:client` (mocked data, no shared-database writes).
