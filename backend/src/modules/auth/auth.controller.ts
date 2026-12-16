import type { Request, Response } from "express";

import {
  AuthServiceError,
  getAuthenticatedUser,
  loginSchema,
  logoutAllUserSessions,
  logoutUser,
  refreshUserSession,
  registerSchema,
  registerUser,
  loginUser,
} from "./auth.service";

import { env } from "../../config/env";

// ======================================================
// COOKIE CONFIGURATION
// ======================================================

export const REFRESH_COOKIE_NAME = "saane_refresh";

function getRequestContext(req: Request) {
  return {
    ipAddress: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
  };
}

function setRefreshCookie(
  res: Response,
  token: string,
  expiresAt: Date
): void {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SECURE ? "none" : "lax",
    path: "/api/auth",
    maxAge: Math.max(0, expiresAt.getTime() - Date.now()),
  });
}

export function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SECURE ? "none" : "lax",
    path: "/api/auth",
  });
}

// ======================================================
// ERROR HANDLING
// ======================================================

function sendServiceError(
  res: Response,
  error: unknown
): void {
  if (error instanceof AuthServiceError) {
    res.status(error.statusCode).json({
      success: false,
      error: {
        code: error.code,
        message: error.message,
      },
    });

    return;
  }

  console.error("Authentication operation failed:", error);

  res.status(500).json({
    success: false,
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "An unexpected error occurred.",
    },
  });
}

// ======================================================
// REGISTER
// ======================================================

export async function register(
  req: Request,
  res: Response
): Promise<void> {
  const parsed = registerSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Please check the registration details.",
        details: parsed.error.issues,
      },
    });

    return;
  }

  try {
    const result = await registerUser(
      parsed.data,
      getRequestContext(req)
    );

    setRefreshCookie(
      res,
      result.refreshToken,
      result.expiresAt
    );

    res.status(201).json({
      success: true,
      data: {
        user: result.user,
        accessToken: result.accessToken,
        tokenType: "Bearer",
        expiresAt: result.expiresAt,
        emailVerified: false,
      },
    });
  } catch (error) {
    sendServiceError(res, error);
  }
}

// ======================================================
// LOGIN
// ======================================================

export async function login(
  req: Request,
  res: Response
): Promise<void> {
  const parsed = loginSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Please provide a valid email and password.",
      },
    });

    return;
  }

  try {
    const result = await loginUser(
      parsed.data,
      getRequestContext(req)
    );

    setRefreshCookie(
      res,
      result.refreshToken,
      result.expiresAt
    );

    res.status(200).json({
      success: true,
      data: {
        user: result.user,
        accessToken: result.accessToken,
        tokenType: "Bearer",
        expiresAt: result.expiresAt,
      },
    });
  } catch (error) {
    sendServiceError(res, error);
  }
}

// ======================================================
// REFRESH
// ======================================================

export async function refresh(
  req: Request,
  res: Response
): Promise<void> {
  const refreshToken = req.cookies?.[REFRESH_COOKIE_NAME];

  if (!refreshToken || typeof refreshToken !== "string") {
    res.status(401).json({
      success: false,
      error: {
        code: "REFRESH_TOKEN_REQUIRED",
        message: "Your session has expired. Please log in again.",
      },
    });

    return;
  }

  try {
    const result = await refreshUserSession(refreshToken);

    setRefreshCookie(
      res,
      result.refreshToken,
      result.expiresAt
    );

    res.status(200).json({
      success: true,
      data: {
        user: result.user,
        accessToken: result.accessToken,
        tokenType: "Bearer",
        expiresAt: result.expiresAt,
      },
    });
  } catch (error) {
    clearRefreshCookie(res);
    sendServiceError(res, error);
  }
}

// ======================================================
// LOGOUT
// ======================================================

export async function logout(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const refreshToken = req.cookies?.[REFRESH_COOKIE_NAME];

    await logoutUser(
      typeof refreshToken === "string"
        ? refreshToken
        : undefined,
      getRequestContext(req)
    );

    clearRefreshCookie(res);

    res.status(200).json({
      success: true,
      data: {
        message: "Logged out successfully.",
      },
    });
  } catch (error) {
    sendServiceError(res, error);
  }
}

// ======================================================
// LOGOUT ALL
// ======================================================

export async function logoutAll(
  req: Request,
  res: Response
): Promise<void> {
  try {
    if (!req.auth) {
      res.status(401).json({
        success: false,
        error: {
          code: "AUTHENTICATION_REQUIRED",
          message: "Authentication is required.",
        },
      });

      return;
    }

    await logoutAllUserSessions(
      req.auth.userId,
      getRequestContext(req)
    );

    clearRefreshCookie(res);

    res.status(200).json({
      success: true,
      data: {
        message: "All sessions have been revoked.",
      },
    });
  } catch (error) {
    sendServiceError(res, error);
  }
}

// ======================================================
// CURRENT USER
// ======================================================

export async function me(
  req: Request,
  res: Response
): Promise<void> {
  try {
    if (!req.auth) {
      res.status(401).json({
        success: false,
        error: {
          code: "AUTHENTICATION_REQUIRED",
          message: "Authentication is required.",
        },
      });

      return;
    }

    const user = await getAuthenticatedUser(req.auth.userId);

    res.status(200).json({
      success: true,
      data: { user },
    });
  } catch (error) {
    sendServiceError(res, error);
  }
}