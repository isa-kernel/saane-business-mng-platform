
import type { RequestHandler } from "express";
import { and, eq, gt, isNull } from "drizzle-orm";

import { db } from "../db/client";
import { sessions, users } from "../db/schema";
import { verifyAccessToken } from "../modules/auth/auth.service";

export const authenticate: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    const authorization = req.get("authorization");

    if (!authorization?.startsWith("Bearer ")) {
      res.status(401).json({
        success: false,
        error: {
          code: "AUTHENTICATION_REQUIRED",
          message: "Authentication is required.",
        },
      });
      return;
    }

    const token = authorization.slice(7);
    const claims = await verifyAccessToken(token);

    const [activeSession] = await db
      .select({
        userId: sessions.userId,
        sessionId: sessions.id,
      })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(
        and(
          eq(sessions.id, claims.sessionId),
          eq(sessions.userId, claims.userId),
          isNull(sessions.revokedAt),
          gt(sessions.expiresAt, new Date()),
          eq(users.status, "active"),
          eq(users.isActive, true)
        )
      )
      .limit(1);

    if (!activeSession) {
      res.status(401).json({
        success: false,
        error: {
          code: "SESSION_INVALID",
          message: "Your session is no longer valid.",
        },
      });
      return;
    }

    req.auth = {
      userId: activeSession.userId,
      sessionId: activeSession.sessionId,
    };

    next();
  } catch {
    res.status(401).json({
      success: false,
      error: {
        code: "INVALID_ACCESS_TOKEN",
        message: "Authentication failed. Please log in again.",
      },
    });
  }
};
