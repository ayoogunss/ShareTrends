const { Pool } = require('pg');
require('dotenv').config();

// Create Postgresql connection pool
const pool = new Pool({
    user: process.env.PSQL_USER,
    host: process.env.PSQL_HOST,
    database: process.env.PSQL_DATABASE,
    password: process.env.PSQL_PASSWORD,
    port: process.env.PSQL_PORT,
    connectionTimeoutMillis: 5000,
    query_timeout: 10000,
    ssl: {rejectUnauthorized: false}
});

// Export pool for use in other files
module.exports = pool;
