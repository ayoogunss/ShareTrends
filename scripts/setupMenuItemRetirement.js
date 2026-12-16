const fs = require('node:fs');
const path = require('node:path');
const pool = require('../database/db');

pool.query(fs.readFileSync(path.join(__dirname, '../database/menuItemRetirementSchema.sql'), 'utf8'))
    .then(() => console.log('Menu item retirement is ready.'))
    .catch(error => {
        console.error('Unable to set up menu item retirement:', error.message);
        process.exitCode = 1;
    })
    .finally(() => pool.end());
