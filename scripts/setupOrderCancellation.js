const fs = require('node:fs');
const path = require('node:path');
const pool = require('../database/db');
pool.query(fs.readFileSync(path.join(__dirname, '../database/orderCancellationSchema.sql'), 'utf8'))
    .then(() => console.log('Order cancellation table is ready.'))
    .catch(() => { console.error('Cancellation setup failed. Verify database access and run auth:setup first.'); process.exitCode = 1; })
    .finally(() => pool.end());
