const fs = require('node:fs');
const path = require('node:path');
const pool = require('../database/db');
pool.query(fs.readFileSync(path.join(__dirname, '../database/authSchema.sql'), 'utf8'))
    .then(() => console.log('Authentication tables are ready.'))
    .catch(() => { console.error('Authentication schema setup failed. Check database access and the cashiers table.'); process.exitCode = 1; })
    .finally(() => pool.end());
