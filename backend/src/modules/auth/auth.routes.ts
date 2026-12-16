import { Router, type Request, type Response, type NextFunction } from "express";
import { rateLimit } from "express-rate-limit";
import {
  login, logout, logoutAll, me, refresh,
} from "./auth.controller";
import {
  changePasswordHandler, forgotPassword, registerUnverified,
  resendVerificationEmail, resetPasswordHandler, verifyEmailAddress,
} from "./auth-security.controller";
import { authenticate } from "../../middleware/auth.middleware";
import { env } from "../../config/env";

export const authRouter = Router();

const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false,
  message: { success: false, error: { code: "TOO_MANY_REQUESTS", message: "Too many authentication attempts. Please try again later." } },
});
const recoveryRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: true, legacyHeaders: false,
  message: { success: false, error: { code: "TOO_MANY_REQUESTS", message: "Too many requests. Please try again later." } },
});
const requireFrontendOrigin = (req: Request, res: Response, next: NextFunction): void => {
  const origin = req.get("origin");
  if (!origin || origin !== env.FRONTEND_URL) {
    res.status(403).json({ success: false, error: { code: "INVALID_ORIGIN", message: "This request origin is not allowed." } });
    return;
  }
  next();
};

authRouter.post("/register", authRateLimiter, requireFrontendOrigin, registerUnverified);
authRouter.post("/login", authRateLimiter, requireFrontendOrigin, login);
authRouter.post("/refresh", authRateLimiter, requireFrontendOrigin, refresh);
authRouter.post("/logout", requireFrontendOrigin, logout);
authRouter.post("/logout-all", requireFrontendOrigin, authenticate, logoutAll);
authRouter.get("/me", authenticate, me);

authRouter.post("/verify-email", recoveryRateLimiter, requireFrontendOrigin, verifyEmailAddress);
authRouter.post("/resend-verification", recoveryRateLimiter, requireFrontendOrigin, resendVerificationEmail);
authRouter.post("/forgot-password", recoveryRateLimiter, requireFrontendOrigin, forgotPassword);
authRouter.post("/reset-password", recoveryRateLimiter, requireFrontendOrigin, resetPasswordHandler);
authRouter.post("/change-password", authRateLimiter, requireFrontendOrigin, authenticate, changePasswordHandler);
