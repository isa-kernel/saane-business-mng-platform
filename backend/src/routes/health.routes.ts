
import { Router } from "express";

import { checkDatabaseConnection } from "../db/client";

export const healthRouter = Router();

healthRouter.get("/", async (_req, res) => {
  try {
    await checkDatabaseConnection();

    return res.status(200).json({
      success: true,
      data: {
        status: "healthy",
        service: "saane-business-platform-api",
        database: "connected",
        timestamp: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error("Health check failed:", error);

    return res.status(503).json({
      success: false,
      error: {
        code: "DATABASE_UNAVAILABLE",
        message: "Database connection failed.",
      },
    });
  }
});
