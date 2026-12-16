
import express from "express";
import cors from "cors";
import helmet from "helmet";

import { env } from "./config/env";
import { healthRouter } from "./routes/health.routes";

const app = express();

app.use(helmet());

app.use(
  cors({
    origin: env.FRONTEND_URL,
    credentials: true,
  })
);

app.use(express.json({ limit: "1mb" }));

app.use("/api/health", healthRouter);

export default app;
