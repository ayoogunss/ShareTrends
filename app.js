const express = require('express');
const path = require('path');

const { sessionMiddleware, loadUser } = require('./middleware/auth');

const {
    customerSessionMiddleware,
    loadCustomer
} = require('./middleware/customerAuth');

function createApp({sessionStore,customerSessionStore} = {}) {
    const app = express();
    if (process.env.NODE_ENV === 'production') app.set('trust proxy', 1);
    app.locals.reactAssets = require('./services/reactAssets');

    // Configure EJS and the views directory
    app.set('view engine', 'ejs');
    app.set('views', path.join(__dirname, 'views'));

    // Parse incoming JSON and HTML form submissions
    app.use(express.json({ limit: '32kb' }));
    app.use(express.urlencoded({ extended: true, limit: '32kb' }));

    // Serve CSS, browser JavaScript, and images
    app.use(express.static(path.join(__dirname, 'public')));

    app.use(['/auth', '/cashier', '/manager', '/login', '/staff'], sessionMiddleware(sessionStore), loadUser);
    app.use('/auth', require('./routes/authRoutes'));
    app.get('/login', (req, res) => res.render('cashier'));
    app.get('/staff', (req, res) => req.user ? res.render('cashier') : res.redirect('/login'));

    const customerSessions = customerSessionMiddleware(customerSessionStore);

    app.use(
        ['/customer-auth', '/kiosk'],
        customerSessions,
        loadCustomer
    );

    app.use(
        '/customer-auth',
        require('./routes/customerAuthRoutes')
    );
    // Import routes
    const hubRoutes = require('./routes/hubRoutes');
    const cashierRoutes = require('./routes/cashierRoutes');
    const managerRoutes = require('./routes/managerRoutes');
    const kioskRoutes = require('./routes/kioskRoutes');

    // Register routes: Portal Hub is the home page
    app.use('/', hubRoutes);
    app.use('/cashier', cashierRoutes);
    app.use('/manager', managerRoutes);
    app.use('/kiosk', kioskRoutes);

    // Handle errors from routes, controllers, and request parsing
    app.use((error, req, res, next) => {
        console.error(error);
        const status = error.status === 400 || error.status === 413 ? error.status : 500;
        res.status(status).json({
            error: status === 413 ? 'Request is too large.' : 'Unable to process the request.'
        });
    });

    return app;
}

// Start the server only when this file is run directly
if (require.main === module) {
    const app = createApp();
    const port = process.env.PORT || 3000;
    app.listen(port, () => {
        console.log(`POS available at http://localhost:${port}`);
    });
}

module.exports = createApp;
