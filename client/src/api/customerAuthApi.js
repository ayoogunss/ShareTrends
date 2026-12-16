export class CustomerAuthError extends Error {
    constructor(message, status = 0) {
        super(message);
        this.name = 'CustomerAuthError';
        this.status = status;
    }
}

async function request(path, options = {}) {
    let response;

    try {
        response = await fetch(`/customer-auth${path}`, {
            credentials: 'same-origin',
            ...options
        });
    } catch (error) {
        if (error.name === 'AbortError') {
            throw error;
        }

        throw new CustomerAuthError(
            'Unable to connect to the server. Check your connection and try again.'
        );
    }

    let result;

    try {
        result = await response.json();
    } catch {
        throw new CustomerAuthError(
            'The server returned an unexpected response.',
            response.status
        );
    }

    if (!response.ok) {
        throw new CustomerAuthError(
            result.error || 'Unable to complete the request.',
            response.status
        );
    }

    return result;
}

export function getCustomerSession(signal) {
    return request('/me', { signal });
}

export function registerCustomer(
    {
        firstName,
        lastName,
        phoneNumber,
        pin,
        pinConfirmation
    },
    csrfToken
) {
    return request('/register', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': csrfToken
        },
        body: JSON.stringify({
            firstName,
            lastName,
            phoneNumber,
            pin,
            pinConfirmation
        })
    });
}

export function loginCustomer(phoneNumber, pin, csrfToken) {
    return request('/login', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': csrfToken
        },
        body: JSON.stringify({
            phoneNumber,
            pin
        })
    });
}

export function logoutCustomer(csrfToken) {
    return request('/logout', {
        method: 'POST',
        headers: {
            'X-CSRF-Token': csrfToken
        }
    });
}