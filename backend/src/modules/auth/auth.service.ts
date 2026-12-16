import argon2 from "argon2";
import { randomBytes, createHash, randomUUID } from "node:crypto";
import { z } from "zod";

import {
  and,
  eq,
  inArray,
  isNull,
} from "drizzle-orm";

import { db } from "../../db/client";
import {
  users,
  sessions,
  sessionRefreshTokens,
  auditLogs,
} from "../../db/schema";

import { env } from "../../config/env";

// ======================================================
// VALIDATION SCHEMAS
// ======================================================

export const registerSchema = z.object({
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(255),
  password: z.string().min(12).max(128),
});

export const loginSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(1).max(128),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;

// ======================================================
// TOKEN CONFIGURATION
// ======================================================

const ISSUER = "saane-business-platform-api";
const AUDIENCE = "saane-business-platform-client";

function getSecretKey(): Uint8Array {
  return new TextEncoder().encode(env.JWT_ACCESS_SECRET);
}

// ======================================================
// REFRESH TOKEN UTILITIES
// ======================================================

export function generateRefreshToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashRefreshToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

// ======================================================
// ACCESS TOKEN UTILITIES
// ======================================================

export async function createAccessToken(
  userId: string,
  sessionId: string
): Promise<string> {
  const { SignJWT } = await import("jose");

  return new SignJWT({
    sid: sessionId,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setJti(randomBytes(16).toString("hex"))
    .setExpirationTime(`${env.ACCESS_TOKEN_TTL_SECONDS}s`)
    .sign(getSecretKey());
}

export async function verifyAccessToken(
  token: string
): Promise<{ userId: string; sessionId: string }> {
  const { jwtVerify } = await import("jose");

  const { payload } = await jwtVerify(token, getSecretKey(), {
    algorithms: ["HS256"],
    issuer: ISSUER,
    audience: AUDIENCE,
  });

  if (
    typeof payload.sub !== "string" ||
    typeof payload.sid !== "string"
  ) {
    throw new Error("Invalid access token claims.");
  }

  return {
    userId: payload.sub,
    sessionId: payload.sid,
  };
}

// ======================================================
// AUTHENTICATION TYPES
// ======================================================

export class AuthServiceError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly code: string
  ) {
    super(message);
    this.name = "AuthServiceError";
  }
}

export interface RequestContext {
  ipAddress: string | null;
  userAgent: string | null;
}

export interface AuthUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
}

export interface AuthResult {
  user: AuthUser;
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
}

// ======================================================
// INTERNAL HELPERS
// ======================================================

function getSessionExpiry(): Date {
  return new Date(
    Date.now() +
    env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000
  );
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "23505"
  );
}

function getUserDto(user: {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
}): AuthUser {
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
  };
}

// ======================================================
// CREATE LOGIN SESSION
// ======================================================

async function createLoginSession(
  userId: string,
  user: AuthUser,
  context: RequestContext,
  action: string
): Promise<AuthResult> {
  const sessionId = randomUUID();
  const tokenFamilyId = randomUUID();
  const refreshToken = generateRefreshToken();
  const tokenHash = hashRefreshToken(refreshToken);
  const expiresAt = getSessionExpiry();

  const accessToken = await createAccessToken(userId, sessionId);
  const now = new Date();

  await db.transaction(async (tx) => {
    await tx.insert(sessions).values({
      id: sessionId,
      userId,
      tokenFamilyId,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
      lastUsedAt: now,
      expiresAt,
    });

    await tx.insert(sessionRefreshTokens).values({
      sessionId,
      tokenHash,
      expiresAt,
    });

    await tx.insert(auditLogs).values({
      userId,
      action,
      outcome: "success",
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });
  });

  return {
    user,
    accessToken,
    refreshToken,
    expiresAt,
  };
}

// ======================================================
// REGISTER
// ======================================================

export async function registerUser(
  input: RegisterInput,
  context: RequestContext
): Promise<AuthResult> {
  const email = input.email.trim().toLowerCase();
  const userId = randomUUID();

  const passwordHash = await argon2.hash(input.password, {
    type: argon2.argon2id,
  });

  const user: AuthUser = {
    id: userId,
    firstName: input.firstName,
    lastName: input.lastName,
    email,
  };

  const sessionId = randomUUID();
  const tokenFamilyId = randomUUID();
  const refreshToken = generateRefreshToken();
  const tokenHash = hashRefreshToken(refreshToken);
  const expiresAt = getSessionExpiry();
  const accessToken = await createAccessToken(userId, sessionId);
  const now = new Date();

  try {
    await db.transaction(async (tx) => {
      await tx.insert(users).values({
        id: userId,
        firstName: input.firstName,
        lastName: input.lastName,
        email,
        passwordHash,
        status: "active",
        isActive: true,
      });

      await tx.insert(sessions).values({
        id: sessionId,
        userId,
        tokenFamilyId,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        lastUsedAt: now,
        expiresAt,
      });

      await tx.insert(sessionRefreshTokens).values({
        sessionId,
        tokenHash,
        expiresAt,
      });

      await tx.insert(auditLogs).values({
        userId,
        action: "auth.register",
        outcome: "success",
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
      });
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AuthServiceError(
        "An account with this email already exists.",
        409,
        "EMAIL_ALREADY_REGISTERED"
      );
    }

    throw error;
  }

  return {
    user,
    accessToken,
    refreshToken,
    expiresAt,
  };
}

// ======================================================
// LOGIN
// ======================================================

export async function loginUser(
  input: LoginInput,
  context: RequestContext
): Promise<AuthResult> {
  const email = input.email.trim().toLowerCase();

  const [user] = await db
    .select({
      id: users.id,
      firstName: users.firstName,
      lastName: users.lastName,
      email: users.email,
      passwordHash: users.passwordHash,
      status: users.status,
      isActive: users.isActive,
    })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  let passwordValid = false;

  if (user?.passwordHash) {
    try {
      passwordValid = await argon2.verify(
        user.passwordHash,
        input.password
      );
    } catch {
      passwordValid = false;
    }
  } else {
    // Perform password-hashing work even when the account is unknown.
    await argon2.hash(input.password, {
      type: argon2.argon2id,
    });
  }

  if (
    !user ||
    !passwordValid ||
    user.status !== "active" ||
    !user.isActive
  ) {
    await db.insert(auditLogs).values({
      userId: user?.id ?? null,
      action: "auth.login_failed",
      outcome: "failure",
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });

    throw new AuthServiceError(
      "Invalid email or password.",
      401,
      "INVALID_CREDENTIALS"
    );
  }

  const result = await createLoginSession(
    user.id,
    getUserDto(user),
    context,
    "auth.login"
  );

  await db
    .update(users)
    .set({ lastLoginAt: new Date() })
    .where(eq(users.id, user.id));

  return result;
}

// ======================================================
// REFRESH SESSION
// ======================================================

export async function refreshUserSession(
  refreshToken: string
): Promise<AuthResult> {
  const tokenHash = hashRefreshToken(refreshToken);
  const newRefreshToken = generateRefreshToken();
  const newTokenHash = hashRefreshToken(newRefreshToken);
  const now = new Date();

  const result = await db.transaction(async (tx) => {
    const [record] = await tx
      .select({
        tokenId: sessionRefreshTokens.id,
        tokenSessionId: sessionRefreshTokens.sessionId,
        tokenExpiresAt: sessionRefreshTokens.expiresAt,
        tokenUsedAt: sessionRefreshTokens.usedAt,
        tokenRevokedAt: sessionRefreshTokens.revokedAt,

        sessionId: sessions.id,
        userId: sessions.userId,
        tokenFamilyId: sessions.tokenFamilyId,
        sessionExpiresAt: sessions.expiresAt,
        sessionRevokedAt: sessions.revokedAt,

        firstName: users.firstName,
        lastName: users.lastName,
        email: users.email,
        userStatus: users.status,
        userIsActive: users.isActive,
      })
      .from(sessionRefreshTokens)
      .innerJoin(
        sessions,
        eq(sessionRefreshTokens.sessionId, sessions.id)
      )
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(eq(sessionRefreshTokens.tokenHash, tokenHash))
      .for("update")
      .limit(1);

    if (!record) {
      return { kind: "invalid" as const };
    }

    if (
      record.tokenRevokedAt ||
      record.sessionRevokedAt
    ) {
      return { kind: "invalid" as const };
    }

    if (record.tokenUsedAt) {
      const familySessions = await tx
        .select({ id: sessions.id })
        .from(sessions)
        .where(eq(sessions.tokenFamilyId, record.tokenFamilyId))
        .for("update");

      const sessionIds = familySessions.map((item) => item.id);

      if (sessionIds.length > 0) {
        await tx
          .update(sessions)
          .set({
            revokedAt: now,
            revokeReason: "Refresh token reuse detected",
          })
          .where(inArray(sessions.id, sessionIds));

        await tx
          .update(sessionRefreshTokens)
          .set({ revokedAt: now })
          .where(inArray(sessionRefreshTokens.sessionId, sessionIds));
      }

      return { kind: "reuse" as const };
    }

    if (
      record.tokenExpiresAt <= now ||
      record.sessionExpiresAt <= now ||
      record.userStatus !== "active" ||
      !record.userIsActive
    ) {
      await tx
        .update(sessions)
        .set({
          revokedAt: now,
          revokeReason: "Expired or inactive account",
        })
        .where(eq(sessions.id, record.sessionId));

      await tx
        .update(sessionRefreshTokens)
        .set({ revokedAt: now })
        .where(eq(sessionRefreshTokens.sessionId, record.sessionId));

      return { kind: "invalid" as const };
    }

    const accessToken = await createAccessToken(
      record.userId,
      record.sessionId
    );

    await tx
      .update(sessionRefreshTokens)
      .set({ usedAt: now })
      .where(eq(sessionRefreshTokens.id, record.tokenId));

    await tx.insert(sessionRefreshTokens).values({
      sessionId: record.sessionId,
      tokenHash: newTokenHash,
      expiresAt: record.sessionExpiresAt,
    });

    await tx
      .update(sessions)
      .set({ lastUsedAt: now })
      .where(eq(sessions.id, record.sessionId));

    return {
      kind: "success" as const,
      user: {
        id: record.userId,
        firstName: record.firstName,
        lastName: record.lastName,
        email: record.email,
      },
      sessionId: record.sessionId,
      accessToken,
      expiresAt: record.sessionExpiresAt,
    };
  });

  if (result.kind === "reuse") {
    throw new AuthServiceError(
      "Session revoked because refresh-token reuse was detected.",
      401,
      "REFRESH_TOKEN_REUSE"
    );
  }

  if (result.kind === "invalid") {
    throw new AuthServiceError(
      "Your session has expired. Please log in again.",
      401,
      "INVALID_REFRESH_TOKEN"
    );
  }

  return {
    user: result.user,
    accessToken: result.accessToken,
    refreshToken: newRefreshToken,
    expiresAt: result.expiresAt,
  };
}

// ======================================================
// LOGOUT
// ======================================================

export async function logoutUser(
  refreshToken: string | undefined,
  context: RequestContext
): Promise<void> {
  if (!refreshToken) return;

  const tokenHash = hashRefreshToken(refreshToken);
  const now = new Date();

  await db.transaction(async (tx) => {
    const [record] = await tx
      .select({
        sessionId: sessionRefreshTokens.sessionId,
        userId: sessions.userId,
      })
      .from(sessionRefreshTokens)
      .innerJoin(
        sessions,
        eq(sessionRefreshTokens.sessionId, sessions.id)
      )
      .where(eq(sessionRefreshTokens.tokenHash, tokenHash))
      .limit(1)
      .for("update");

    if (!record) return;

    await tx
      .update(sessions)
      .set({
        revokedAt: now,
        revokeReason: "User logout",
      })
      .where(eq(sessions.id, record.sessionId));

    await tx
      .update(sessionRefreshTokens)
      .set({ revokedAt: now })
      .where(eq(sessionRefreshTokens.sessionId, record.sessionId));

    await tx.insert(auditLogs).values({
      userId: record.userId,
      action: "auth.logout",
      outcome: "success",
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });
  });
}

// ======================================================
// LOGOUT ALL SESSIONS
// ======================================================

export async function logoutAllUserSessions(
  userId: string,
  context: RequestContext
): Promise<void> {
  const now = new Date();

  await db.transaction(async (tx) => {
    const revokedSessions = await tx
      .update(sessions)
      .set({
        revokedAt: now,
        revokeReason: "User logged out all devices",
      })
      .where(
        and(
          eq(sessions.userId, userId),
          isNull(sessions.revokedAt)
        )
      )
      .returning({ id: sessions.id });

    const sessionIds = revokedSessions.map((item) => item.id);

    if (sessionIds.length > 0) {
      await tx
        .update(sessionRefreshTokens)
        .set({ revokedAt: now })
        .where(inArray(sessionRefreshTokens.sessionId, sessionIds));
    }

    await tx.insert(auditLogs).values({
      userId,
      action: "auth.logout_all",
      outcome: "success",
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });
  });
}

// ======================================================
// GET AUTHENTICATED USER
// ======================================================

export async function getAuthenticatedUser(
  userId: string
): Promise<AuthUser> {
  const [user] = await db
    .select({
      id: users.id,
      firstName: users.firstName,
      lastName: users.lastName,
      email: users.email,
    })
    .from(users)
    .where(
      and(
        eq(users.id, userId),
        eq(users.status, "active"),
        eq(users.isActive, true)
      )
    )
    .limit(1);

  if (!user) {
    throw new AuthServiceError(
      "User account is unavailable.",
      401,
      "ACCOUNT_UNAVAILABLE"
    );
  }

  return user;
}