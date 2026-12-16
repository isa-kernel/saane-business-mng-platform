require("dotenv").config();

const { Client } = require("pg");
const fs = require("fs");
const path = require("path");

async function testMigrations() {
  const client = new Client({
    connectionString: process.env.MIGRATION_DATABASE_URL,
    connectionTimeoutMillis: 15000
  });

  let transactionStarted = false;

  try {
    await client.connect();
    console.log("Connected to Neon successfully.\n");

    await client.query("BEGIN");
    transactionStarted = true;

    const migrations = [
      "0000_hard_bloodstorm.sql",
      "0001_empty_pet_avengers.sql"
    ];

    for (const filename of migrations) {
      const filepath = path.join(__dirname, "drizzle", filename);
      const sql = fs.readFileSync(filepath, "utf8");

      const statements = sql
        .split("--> statement-breakpoint")
        .map(statement => statement.trim())
        .filter(statement => statement.length > 0);

      console.log(`Testing ${filename}`);
      console.log(`Statements found: ${statements.length}`);

      for (let i = 0; i < statements.length; i++) {
        try {
          await client.query(statements[i]);
          console.log(`  Statement ${i + 1}: OK`);
        } catch (error) {
          console.error(`\nFAILED: ${filename}`);
          console.error(`Statement number: ${i + 1}`);
          console.error("PostgreSQL error:", error.message);
          console.error("Error code:", error.code);
          console.error("Detail:", error.detail);
          console.error("Hint:", error.hint);
          console.error("\nSQL statement:");
          console.error(statements[i]);

          throw error;
        }
      }
    }

    console.log("\nBoth migrations executed successfully in the test transaction.");

  } catch (error) {
    console.error("\nDiagnostic failed:", error.message);
  } finally {
    if (transactionStarted) {
      await client.query("ROLLBACK");
      console.log("\nTest transaction rolled back. No migration changes were committed.");
    }

    await client.end();
  }
}

testMigrations();
