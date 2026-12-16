
import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import type { ErrorRequestHandler } from "express";

import { env } from "./config/env";
import { healthRouter } from "./routes/health.routes";
import { authRouter } from "./modules/auth/auth.routes";

const app = express();

// ======================================================
// TRUST PROXY
// ======================================================

if (env.NODE_ENV === "production") {
  app.set("trust proxy", 1);
}

// ======================================================
// SECURITY MIDDLEWARE
// ======================================================

app.use(helmet());

app.use(
  cors({
    origin: env.FRONTEND_URL,
    credentials: true,
  })
);

// ======================================================
// REQUEST PARSING
// ======================================================

app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

// ======================================================
// API ROUTES
// ======================================================

app.use("/api/health", healthRouter);
app.use("/api/auth", authRouter);

// ======================================================
// GLOBAL ERROR HANDLER
// ======================================================

const errorHandler: ErrorRequestHandler = (
  error,
  _req,
  res,
  _next
) => {
  console.error("Unhandled API error:", error);

  res.status(500).json({
    success: false,
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "An unexpected server error occurred.",
    },
  });
};

app.use(errorHandler);

export default app;
