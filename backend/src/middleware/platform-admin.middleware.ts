import { eq } from "drizzle-orm";
import type { RequestHandler } from "express";
import { db } from "../db/client";
import { platformAdministrators } from "../db/schema";

export const requirePlatformAdmin: RequestHandler = async (req, res, next) => {
  const userId = req.auth?.userId;
  if (!userId) {
    res.status(401).json({ success: false, error: { code: "AUTHENTICATION_REQUIRED", message: "Authentication is required." } });
    return;
  }
  try {
    const [admin] = await db.select({
      userId: platformAdministrators.userId,
      accessLevel: platformAdministrators.accessLevel,
      isActive: platformAdministrators.isActive,
    }).from(platformAdministrators).where(eq(platformAdministrators.userId, userId))
      .limit(1);
    if (!admin || !admin.isActive || admin.accessLevel !== "super_admin") {
      res.status(403).json({ success: false, error: { code: "PLATFORM_ACCESS_DENIED", message: "Platform administrator access is required." } });
      return;
    }
    req.platformAdmin = { userId: admin.userId, accessLevel: admin.accessLevel };
    next();
  } catch (error) {
    next(error);
  }
};
