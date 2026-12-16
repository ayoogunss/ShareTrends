import { useState } from 'react';
import {
    loginCustomer,
    registerCustomer
} from '../api/customerAuthApi';
import CUSTOMER_AUTH_TEXT from '../constants/customerAuthText';

function hasValidPhoneNumber(value) {
    let digits = value.replace(/\D/g, '');

    if (digits.length === 11 && digits.startsWith('1')) {
        digits = digits.slice(1);
    }

    return digits.length === 10;
}

function CustomerAuthPanel({
    csrfToken,
    onAuthenticated,
    onContinueAsGuest,
    translate = (value) => value
}) {
    const [mode, setMode] = useState('choices');
    const [firstName, setFirstName] = useState('');
    const [lastName, setLastName] = useState('');
    const [phoneNumber, setPhoneNumber] = useState('');
    const [pin, setPin] = useState('');
    const [pinConfirmation, setPinConfirmation] = useState('');
    const [guestName, setGuestName] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    function changeMode(nextMode) {
        if (busy) {
            return;
        }

        setMode(nextMode);
        setError('');
        setPin('');
        setPinConfirmation('');
    }

    function handlePinChange(setValue, value) {
        setValue(value.replace(/\D/g, '').slice(0, 6));
    }

    async function handleLogin(event) {
        event.preventDefault();

        if (busy) {
            return;
        }

        if (!hasValidPhoneNumber(phoneNumber)) {
            setError(CUSTOMER_AUTH_TEXT.invalidPhone);
            return;
        }

        if (!/^\d{6}$/.test(pin)) {
            setError(CUSTOMER_AUTH_TEXT.invalidPin);
            return;
        }

        if (!csrfToken) {
            setError(CUSTOMER_AUTH_TEXT.signInLoading);
            return;
        }

        setBusy(true);
        setError('');

        try {
            const result = await loginCustomer(
                phoneNumber,
                pin,
                csrfToken
            );

            onAuthenticated(
                result.customer,
                result.csrfToken,
                `${translate(CUSTOMER_AUTH_TEXT.welcomeBack)}, ${result.customer.first_name}!`
            );
        } catch (requestError) {
            setError(requestError.message);
            setPin('');
        } finally {
            setBusy(false);
        }
    }

    async function handleRegistration(event) {
        event.preventDefault();

        if (busy) {
            return;
        }

        if (!firstName.trim() || !lastName.trim()) {
            setError(CUSTOMER_AUTH_TEXT.missingName);
            return;
        }

        if (!hasValidPhoneNumber(phoneNumber)) {
            setError(CUSTOMER_AUTH_TEXT.invalidPhone);
            return;
        }

        if (!/^\d{6}$/.test(pin)) {
            setError(CUSTOMER_AUTH_TEXT.invalidPin);
            return;
        }

        if (pin !== pinConfirmation) {
            setError(CUSTOMER_AUTH_TEXT.pinMismatch);
            return;
        }

        if (!csrfToken) {
            setError(CUSTOMER_AUTH_TEXT.registrationLoading);
            return;
        }

        setBusy(true);
        setError('');

        try {
            const result = await registerCustomer(
                {
                    firstName: firstName.trim(),
                    lastName: lastName.trim(),
                    phoneNumber,
                    pin,
                    pinConfirmation
                },
                csrfToken
            );

            onAuthenticated(
                result.customer,
                result.csrfToken,
                translate(CUSTOMER_AUTH_TEXT.accountCreated)
            );
        } catch (requestError) {
            setError(requestError.message);
            setPin('');
            setPinConfirmation('');
        } finally {
            setBusy(false);
        }
    }

    function handleGuest(event) {
        event.preventDefault();

        const normalizedName = guestName.trim().replace(/\s+/g, ' ');

        if (!normalizedName || normalizedName.length > 80) {
            setError(CUSTOMER_AUTH_TEXT.invalidGuestName);
            return;
        }

        setError('');
        onContinueAsGuest(normalizedName);
    }

    if (mode === 'choices') {
        return (
            <main className="customer-checkin">
                <section className="customer-checkin-card">
                    <div
                        className="customer-checkin-icon"
                        aria-hidden="true"
                    >
                        🧋
                    </div>

                    <h1>{translate(CUSTOMER_AUTH_TEXT.welcomeTitle)}</h1>

                    <p>{translate(CUSTOMER_AUTH_TEXT.welcomeDescription)}</p>

                    <button
                        type="button"
                        onClick={() => changeMode('login')}
                    >
                        {translate(CUSTOMER_AUTH_TEXT.signIn)}
                    </button>

                    <button
                        type="button"
                        className="auth-secondary-button"
                        onClick={() => changeMode('register')}
                    >
                        {translate(CUSTOMER_AUTH_TEXT.createRewardsAccount)}
                    </button>

                    <button
                        type="button"
                        className="auth-guest-button"
                        onClick={() => changeMode('guest')}
                    >
                        {translate(CUSTOMER_AUTH_TEXT.continueAsGuest)}
                    </button>
                </section>
            </main>
        );
    }

    if (mode === 'guest') {
        return (
            <main className="customer-checkin">
                <form
                    className="customer-checkin-card"
                    onSubmit={handleGuest}
                    noValidate
                >
                    <h1>{translate(CUSTOMER_AUTH_TEXT.continueAsGuest)}</h1>

                    <p>{translate(CUSTOMER_AUTH_TEXT.guestDescription)}</p>

                    <label htmlFor="guest-name">
                        {translate(CUSTOMER_AUTH_TEXT.customerName)}
                    </label>

                    <input
                        id="guest-name"
                        type="text"
                        value={guestName}
                        onChange={(event) =>
                            setGuestName(event.target.value)
                        }
                        maxLength={80}
                        autoComplete="name"
                        autoFocus
                    />

                    {error && (
                        <p className="auth-error" role="alert">
                            {translate(error)}
                        </p>
                    )}

                    <button type="submit">
                        {translate(CUSTOMER_AUTH_TEXT.startOrdering)}
                    </button>

                    <button
                        type="button"
                        className="auth-back-button"
                        onClick={() => changeMode('choices')}
                    >
                        {translate(CUSTOMER_AUTH_TEXT.back)}
                    </button>
                </form>
            </main>
        );
    }

    if (mode === 'login') {
        return (
            <main className="customer-checkin">
                <form
                    className="customer-checkin-card"
                    onSubmit={handleLogin}
                    noValidate
                >
                    <h1>{translate(CUSTOMER_AUTH_TEXT.rewardsSignIn)}</h1>

                    <p>{translate(CUSTOMER_AUTH_TEXT.signInDescription)}</p>

                    <label htmlFor="login-phone">
                        {translate(CUSTOMER_AUTH_TEXT.phoneNumber)}
                    </label>

                    <input
                        id="login-phone"
                        type="tel"
                        value={phoneNumber}
                        onChange={(event) =>
                            setPhoneNumber(event.target.value)
                        }
                        maxLength={40}
                        autoComplete="tel"
                        autoFocus
                        disabled={busy}
                    />

                    <label htmlFor="login-pin">
                        {translate(CUSTOMER_AUTH_TEXT.sixDigitPin)}
                    </label>

                    <input
                        id="login-pin"
                        type="password"
                        value={pin}
                        onChange={(event) =>
                            handlePinChange(setPin, event.target.value)
                        }
                        inputMode="numeric"
                        pattern="\d{6}"
                        maxLength={6}
                        autoComplete="current-password"
                        disabled={busy}
                    />

                    {error && (
                        <p className="auth-error" role="alert">
                            {translate(error)}
                        </p>
                    )}

                    <button
                        type="submit"
                        disabled={busy || !csrfToken}
                    >
                        {busy
                            ? translate(CUSTOMER_AUTH_TEXT.signingIn)
                            : translate(CUSTOMER_AUTH_TEXT.signIn)}
                    </button>

                    <button
                        type="button"
                        className="auth-link-button"
                        onClick={() => changeMode('register')}
                        disabled={busy}
                    >
                        {translate(CUSTOMER_AUTH_TEXT.needAccount)}
                    </button>

                    <button
                        type="button"
                        className="auth-back-button"
                        onClick={() => changeMode('choices')}
                        disabled={busy}
                    >
                        {translate(CUSTOMER_AUTH_TEXT.back)}
                    </button>
                </form>
            </main>
        );
    }

    return (
        <main className="customer-checkin">
            <form
                className="customer-checkin-card"
                onSubmit={handleRegistration}
                noValidate
            >
                <h1>{translate(CUSTOMER_AUTH_TEXT.createRewardsAccount)}</h1>

                <p>{translate(CUSTOMER_AUTH_TEXT.registrationDescription)}</p>

                <label htmlFor="register-first-name">
                    {translate(CUSTOMER_AUTH_TEXT.firstName)}
                </label>

                <input
                    id="register-first-name"
                    type="text"
                    value={firstName}
                    onChange={(event) =>
                        setFirstName(event.target.value)
                    }
                    maxLength={50}
                    autoComplete="given-name"
                    autoFocus
                    disabled={busy}
                />

                <label htmlFor="register-last-name">
                    {translate(CUSTOMER_AUTH_TEXT.lastName)}
                </label>

                <input
                    id="register-last-name"
                    type="text"
                    value={lastName}
                    onChange={(event) =>
                        setLastName(event.target.value)
                    }
                    maxLength={50}
                    autoComplete="family-name"
                    disabled={busy}
                />

                <label htmlFor="register-phone">
                    {translate(CUSTOMER_AUTH_TEXT.phoneNumber)}
                </label>

                <input
                    id="register-phone"
                    type="tel"
                    value={phoneNumber}
                    onChange={(event) =>
                        setPhoneNumber(event.target.value)
                    }
                    maxLength={40}
                    autoComplete="tel"
                    disabled={busy}
                />

                <label htmlFor="register-pin">
                    {translate(CUSTOMER_AUTH_TEXT.sixDigitPin)}
                </label>

                <input
                    id="register-pin"
                    type="password"
                    value={pin}
                    onChange={(event) =>
                        handlePinChange(setPin, event.target.value)
                    }
                    inputMode="numeric"
                    pattern="\d{6}"
                    maxLength={6}
                    autoComplete="new-password"
                    disabled={busy}
                />

                <label htmlFor="register-pin-confirmation">
                    {translate(CUSTOMER_AUTH_TEXT.confirmPin)}
                </label>

                <input
                    id="register-pin-confirmation"
                    type="password"
                    value={pinConfirmation}
                    onChange={(event) =>
                        handlePinChange(
                            setPinConfirmation,
                            event.target.value
                        )
                    }
                    inputMode="numeric"
                    pattern="\d{6}"
                    maxLength={6}
                    autoComplete="new-password"
                    disabled={busy}
                />

                {error && (
                    <p className="auth-error" role="alert">
                        {translate(error)}
                    </p>
                )}

                <button
                    type="submit"
                    disabled={busy || !csrfToken}
                >
                    {busy
                        ? translate(CUSTOMER_AUTH_TEXT.creatingAccount)
                        : translate(CUSTOMER_AUTH_TEXT.createAccount)}
                </button>

                <button
                    type="button"
                    className="auth-link-button"
                    onClick={() => changeMode('login')}
                    disabled={busy}
                >
                    {translate(CUSTOMER_AUTH_TEXT.alreadyHaveAccount)}
                </button>

                <button
                    type="button"
                    className="auth-back-button"
                    onClick={() => changeMode('choices')}
                    disabled={busy}
                >
                    {translate(CUSTOMER_AUTH_TEXT.back)}
                </button>
            </form>
        </main>
    );
}

export default CustomerAuthPanel;
