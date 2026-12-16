import { Router, type Request, type Response, type NextFunction } from "express";
import { rateLimit } from "express-rate-limit";

import {
  login,
  logout,
  logoutAll,
  me,
  refresh,
  register,
} from "./auth.controller";

import { authenticate } from "../../middleware/auth.middleware";
import { env } from "../../config/env";

// ======================================================
// ROUTER
// ======================================================

export const authRouter = Router();

// ======================================================
// RATE LIMITING
// ======================================================

const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: "TOO_MANY_REQUESTS",
      message: "Too many authentication attempts. Please try again later.",
    },
  },
});

// ======================================================
// FRONTEND ORIGIN VALIDATION
// ======================================================

const requireFrontendOrigin = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const origin = req.get("origin");

  if (!origin || origin !== env.FRONTEND_URL) {
    res.status(403).json({
      success: false,
      error: {
        code: "INVALID_ORIGIN",
        message: "This request origin is not allowed.",
      },
    });

    return;
  }

  next();
};

// ======================================================
// AUTHENTICATION ROUTES
// ======================================================

authRouter.post(
  "/register",
  authRateLimiter,
  requireFrontendOrigin,
  register
);

authRouter.post(
  "/login",
  authRateLimiter,
  requireFrontendOrigin,
  login
);

authRouter.post(
  "/refresh",
  authRateLimiter,
  requireFrontendOrigin,
  refresh
);

authRouter.post(
  "/logout",
  requireFrontendOrigin,
  logout
);

authRouter.post(
  "/logout-all",
  requireFrontendOrigin,
  authenticate,
  logoutAll
);

authRouter.get(
  "/me",
  authenticate,
  me
);