
import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

import { users } from "./users";

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, {
        onDelete: "restrict",
      }),

    tokenFamilyId: uuid("token_family_id")
      .notNull(),

    ipAddress: varchar("ip_address", {
      length: 100,
    }),

    userAgent: text("user_agent"),

    lastUsedAt: timestamp("last_used_at", {
      withTimezone: true,
      mode: "date",
    }),

    expiresAt: timestamp("expires_at", {
      withTimezone: true,
      mode: "date",
    }).notNull(),

    revokedAt: timestamp("revoked_at", {
      withTimezone: true,
      mode: "date",
    }),

    revokeReason: varchar("revoke_reason", {
      length: 150,
    }),

    createdAt: timestamp("created_at", {
      withTimezone: true,
      mode: "date",
    }).defaultNow().notNull(),
  },
  (table) => [
    index("sessions_user_idx").on(table.userId),

    index("sessions_family_idx").on(
      table.tokenFamilyId
    ),

    index("sessions_expiry_idx").on(
      table.expiresAt
    ),

    index("sessions_user_active_idx").on(
      table.userId,
      table.revokedAt
    ),
  ]
);

export const sessionRefreshTokens = pgTable(
  "session_refresh_tokens",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    sessionId: uuid("session_id")
      .notNull()
      .references(() => sessions.id, {
        onDelete: "restrict",
      }),

    tokenHash: varchar("token_hash", {
      length: 64,
    }).notNull(),

    expiresAt: timestamp("expires_at", {
      withTimezone: true,
      mode: "date",
    }).notNull(),

    usedAt: timestamp("used_at", {
      withTimezone: true,
      mode: "date",
    }),

    revokedAt: timestamp("revoked_at", {
      withTimezone: true,
      mode: "date",
    }),

    createdAt: timestamp("created_at", {
      withTimezone: true,
      mode: "date",
    }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("session_refresh_tokens_hash_unique")
      .on(table.tokenHash),

    index("session_refresh_tokens_session_idx")
      .on(table.sessionId),

    index("session_refresh_tokens_expiry_idx")
      .on(table.expiresAt),
  ]
);
