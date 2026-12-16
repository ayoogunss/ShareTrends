const router = require('express').Router();
const { rateLimit } = require('express-rate-limit');

const {
    registerCustomer,
    authenticateCustomer
} = require('../services/customerAuth');

const {
    customerCsrfToken,
    requireCustomerCsrf
} = require('../middleware/customerAuth');

const registrationLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 30,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
        error: 'Too many registration attempts. Try again later.'
    }
});

const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 50,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
        error: 'Too many login attempts. Try again in 15 minutes.'
    }
});

function regenerateSession(req) {
    return new Promise((resolve, reject) => {
        req.session.regenerate((error) => {
            if (error) {
                reject(error);
            } else {
                resolve();
            }
        });
    });
}

function saveSession(req) {
    return new Promise((resolve, reject) => {
        req.session.save((error) => {
            if (error) {
                reject(error);
            } else {
                resolve();
            }
        });
    });
}

async function establishCustomerSession(req, customerId) {
    /*
     * Regeneration prevents session fixation and removes any previous
     * customer's data from this browser session.
     */
    await regenerateSession(req);

    req.session.customerId = customerId;
    const csrfToken = customerCsrfToken(req);

    await saveSession(req);

    return csrfToken;
}

router.get('/me', (req, res) => {
    res.json({
        customer: req.customer || null,
        csrfToken: customerCsrfToken(req)
    });
});

router.post(
    '/register',
    registrationLimiter,
    requireCustomerCsrf,
    async (req, res, next) => {
        try {
            const customer = await registerCustomer(req.body || {});

            const csrfToken = await establishCustomerSession(
                req,
                customer.customer_id
            );

            res.status(201).json({
                success: true,
                customer,
                csrfToken
            });
        } catch (error) {
            if (error.status) {
                return res.status(error.status).json({
                    error: error.message
                });
            }

            next(error);
        }
    }
);

router.post(
    '/login',
    loginLimiter,
    requireCustomerCsrf,
    async (req, res, next) => {
        try {
            const customer = await authenticateCustomer(
                req.body || {}
            );

            /*
             * Unknown phone numbers, incorrect PINs, inactive accounts,
             * and locked accounts all receive the same response.
             */
            if (!customer) {
                return res.status(401).json({
                    error:
                        'Invalid phone number or PIN, or sign-in is temporarily unavailable.'
                });
            }

            const csrfToken = await establishCustomerSession(
                req,
                customer.customer_id
            );

            res.json({
                success: true,
                customer,
                csrfToken
            });
        } catch (error) {
            next(error);
        }
    }
);

router.post(
    '/logout',
    requireCustomerCsrf,
    (req, res, next) => {
        req.session.destroy((error) => {
            if (error) {
                return next(error);
            }

            res.clearCookie('customer.sid', {
                path: '/'
            });

            res.json({ success: true });
        });
    }
);

module.exports = router;