const fs = require('node:fs');
const path = require('node:path');
const pool = require('../database/db');
pool.query(fs.readFileSync(path.join(__dirname, '../database/googleAuthSchema.sql'), 'utf8'))
    .then(() => console.log('Google authentication schema is ready.'))
    .catch(() => { console.error('Google setup failed. Run auth:setup first and check database permissions.'); process.exitCode = 1; })
    .finally(() => pool.end());
