require("dotenv").config();

const { Client } = require("pg");

async function testConnection() {
  const connectionString = process.env.MIGRATION_DATABASE_URL;

  if (!connectionString) {
    console.error("ERROR: MIGRATION_DATABASE_URL is not loaded.");
    process.exitCode = 1;
    return;
  }

  const url = new URL(connectionString);

  console.log("Migration URL loaded: YES");
  console.log("Database host:", url.hostname);
  console.log("Database name:", url.pathname);

  const client = new Client({
    connectionString,
    connectionTimeoutMillis: 15000
  });

  try {
    await client.connect();

    console.log("PostgreSQL connection: SUCCESS");

    const result = await client.query(`
      SELECT
        current_database() AS database_name,
        current_user AS database_user,
        current_schema() AS active_schema,
        version() AS postgres_version
    `);

    console.log("Database details:", result.rows[0]);

    const tables = await client.query(`
      SELECT table_schema, table_name
      FROM information_schema.tables
      WHERE table_schema IN ('public', 'drizzle')
      ORDER BY table_schema, table_name
    `);

    console.log("Existing tables:", tables.rows);
  } catch (error) {
    console.error("DATABASE CONNECTION ERROR:");
    console.error(error);
    process.exitCode = 1;
  } finally {
    await client.end().catch(() => {});
  }
}

testConnection();
