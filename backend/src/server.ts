
import app from "./app";
import { env } from "./config/env";
import { pool } from "./db/client";

const server = app.listen(env.PORT, () => {
  console.log("-----------------------------------");
  console.log("SAANE Business Platform API");
  console.log(`Server running on port ${env.PORT}`);
  console.log(`Environment: ${env.NODE_ENV}`);
  console.log("-----------------------------------");
});

async function shutdown(): Promise<void> {
  console.log("Shutting down SAANE API...");

  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
}

process.on("SIGINT", () => {
  void shutdown();
});

process.on("SIGTERM", () => {
  void shutdown();
});
