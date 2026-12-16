import argon2 from "argon2";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull, inArray, ne, sql } from "drizzle-orm";
import { db } from "../../db/client";
import { authActionTokens, auditLogs, sessionRefreshTokens, sessions, users } from "../../db/schema";
import { env } from "../../config/env";
import { sendPasswordResetEmail, sendVerificationEmail } from "./security-mailer";

type Purpose = "email_verification" | "password_reset";

export class AuthSecurityError extends Error {
  constructor(message: string, public readonly statusCode: number, public readonly code: string) {
    super(message);
    this.name = "AuthSecurityError";
  }
}

function makeToken(): string { return randomBytes(32).toString("base64url"); }
function hashToken(token: string): string { return createHash("sha256").update(token).digest("hex"); }

async function issueToken(userId: string, purpose: Purpose, ttlMs: number): Promise<string> {
  const token = makeToken();
  const now = new Date();
  await db.transaction(async (tx) => {
    await tx.update(authActionTokens).set({ revokedAt: now })
      .where(and(eq(authActionTokens.userId, userId), eq(authActionTokens.purpose, purpose), isNull(authActionTokens.usedAt), isNull(authActionTokens.revokedAt)));
    await tx.insert(authActionTokens).values({
      userId, purpose, tokenHash: hashToken(token), expiresAt: new Date(now.getTime() + ttlMs),
    });
  });
  return token;
}

async function findUserByEmail(email: string) {
  const [user] = await db.select({
    id: users.id, firstName: users.firstName, lastName: users.lastName,
    email: users.email, emailVerifiedAt: users.emailVerifiedAt, passwordHash: users.passwordHash,
    status: users.status, isActive: users.isActive,
  }).from(users).where(sql`lower(${users.email}) = ${email.trim().toLowerCase()}`).limit(1);
  return user;
}

export async function registerWithVerification(input: {
  firstName: string; lastName: string; email: string; password: string;
}): Promise<void> {
  const email = input.email.trim().toLowerCase();
  const existing = await findUserByEmail(email);
  if (existing) {
    throw new AuthSecurityError("An account with this email already exists.", 409, "EMAIL_ALREADY_REGISTERED");
  }
  const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });
  let userId: string;
  try {
    const [created] = await db.insert(users).values({
      firstName: input.firstName, lastName: input.lastName, email, passwordHash,
      status: "active", isActive: true,
    }).returning({ id: users.id });
    userId = created.id;
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") {
      throw new AuthSecurityError("An account with this email already exists.", 409, "EMAIL_ALREADY_REGISTERED");
    }
    throw error;
  }
  const token = await issueToken(userId, "email_verification", env.EMAIL_VERIFICATION_TTL_HOURS * 60 * 60 * 1000);
  await sendVerificationEmail({ to: email, firstName: input.firstName, token });
}

export async function verifyEmail(token: string): Promise<void> {
  const now = new Date();
  await db.transaction(async (tx) => {
    const [record] = await tx.select({
      id: authActionTokens.id, userId: authActionTokens.userId,
      emailVerifiedAt: users.emailVerifiedAt, status: users.status,
    }).from(authActionTokens).innerJoin(users, eq(authActionTokens.userId, users.id))
      .where(and(eq(authActionTokens.tokenHash, hashToken(token)), eq(authActionTokens.purpose, "email_verification"),
        isNull(authActionTokens.usedAt), isNull(authActionTokens.revokedAt), gt(authActionTokens.expiresAt, now)))
      .limit(1).for("update");
    if (!record) throw new AuthSecurityError("This verification link is invalid or expired.", 400, "VERIFICATION_TOKEN_INVALID");
    await tx.update(users).set({ emailVerifiedAt: now, updatedAt: now, status: "active", isActive: true }).where(eq(users.id, record.userId));
    await tx.update(authActionTokens).set({ usedAt: now }).where(eq(authActionTokens.id, record.id));
    await tx.insert(auditLogs).values({ userId: record.userId, action: "auth.email_verified", outcome: "success" });
  });
}

export async function resendVerification(emailInput: string): Promise<void> {
  const user = await findUserByEmail(emailInput);
  if (!user || user.emailVerifiedAt || user.status !== "active" || !user.isActive) return;
  const token = await issueToken(user.id, "email_verification", env.EMAIL_VERIFICATION_TTL_HOURS * 60 * 60 * 1000);
  await sendVerificationEmail({ to: user.email, firstName: user.firstName, token });
}

export async function requestPasswordReset(emailInput: string): Promise<void> {
  const user = await findUserByEmail(emailInput);
  if (!user || !user.emailVerifiedAt || user.status !== "active" || !user.isActive) return;
  const token = await issueToken(user.id, "password_reset", env.PASSWORD_RESET_TTL_MINUTES * 60 * 1000);
  await sendPasswordResetEmail({ to: user.email, firstName: user.firstName, token });
}

async function revokeAllSessions(tx: any, userId: string, reason: string): Promise<void> {
  const now = new Date();
  const revoked = await tx.update(sessions).set({ revokedAt: now, revokeReason: reason })
    .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt))).returning({ id: sessions.id });
  const ids = revoked.map((item: { id: string }) => item.id);
  if (ids.length) await tx.update(sessionRefreshTokens).set({ revokedAt: now }).where(inArray(sessionRefreshTokens.sessionId, ids));
}

export async function resetPassword(token: string, newPassword: string): Promise<void> {
  const now = new Date();
  const passwordHash = await argon2.hash(newPassword, { type: argon2.argon2id });
  await db.transaction(async (tx) => {
    const [record] = await tx.select({ id: authActionTokens.id, userId: authActionTokens.userId })
      .from(authActionTokens).where(and(eq(authActionTokens.tokenHash, hashToken(token)),
        eq(authActionTokens.purpose, "password_reset"), isNull(authActionTokens.usedAt),
        isNull(authActionTokens.revokedAt), gt(authActionTokens.expiresAt, now)))
      .limit(1).for("update");
    if (!record) throw new AuthSecurityError("This password reset link is invalid or expired.", 400, "PASSWORD_RESET_TOKEN_INVALID");
    await tx.update(users).set({ passwordHash, updatedAt: now }).where(eq(users.id, record.userId));
    await tx.update(authActionTokens).set({ usedAt: now })
      .where(and(eq(authActionTokens.userId, record.userId), eq(authActionTokens.purpose, "password_reset"), isNull(authActionTokens.usedAt), isNull(authActionTokens.revokedAt)));
    await revokeAllSessions(tx, record.userId, "Password reset");
    await tx.insert(auditLogs).values({ userId: record.userId, action: "auth.password_reset", outcome: "success" });
  });
}

export async function changePassword(userId: string, sessionId: string, currentPassword: string, newPassword: string): Promise<void> {
  const [user] = await db.select({ passwordHash: users.passwordHash }).from(users).where(eq(users.id, userId)).limit(1);
  if (!user?.passwordHash || !(await argon2.verify(user.passwordHash, currentPassword))) {
    throw new AuthSecurityError("Current password is incorrect.", 400, "CURRENT_PASSWORD_INVALID");
  }
  const passwordHash = await argon2.hash(newPassword, { type: argon2.argon2id });
  const now = new Date();
  await db.transaction(async (tx) => {
    await tx.update(users).set({ passwordHash, updatedAt: now }).where(eq(users.id, userId));
    const revoked = await tx.update(sessions).set({ revokedAt: now, revokeReason: "Password changed on another device" })
      .where(and(eq(sessions.userId, userId), ne(sessions.id, sessionId), isNull(sessions.revokedAt)))
      .returning({ id: sessions.id });
    const ids = revoked.map((item) => item.id);
    if (ids.length) await tx.update(sessionRefreshTokens).set({ revokedAt: now }).where(inArray(sessionRefreshTokens.sessionId, ids));
    await tx.insert(auditLogs).values({ userId, action: "auth.password_changed", outcome: "success" });
  });
}
