// Keep older startup commands using the same routes as npm start.
const createApp = require('./app');

if (require.main === module) {
    const app = createApp();
    const port = process.env.PORT || 3000;
    app.listen(port, () => console.log(`POS available at http://localhost:${port}`));
}

module.exports = createApp;
