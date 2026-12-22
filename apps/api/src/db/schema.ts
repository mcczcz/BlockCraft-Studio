import type { VfsSnapshot } from "@mc-studio/bedrock";
import {
  bigint,
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import type { StoredSnapshot } from "../storage/snapshot.js";

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  username: text("username").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  disabled: boolean("disabled").default(false).notNull(),
  storageMiB: integer("storage_mib").notNull().default(1024),
  aiDaily: integer("ai_daily").notNull().default(100),
  aiPerMinute: integer("ai_per_minute").notNull().default(10),
  aiConcurrent: integer("ai_concurrent").notNull().default(2),
  aiBudgetCents: integer("ai_budget_cents").notNull().default(5000),
  aiSpendDay: date("ai_spend_day"),
  aiSpentUnits: bigint("ai_spent_units", { mode: "number" }).notNull().default(0),
  role: text("role", { enum: ["admin", "member"] })
    .notNull()
    .default("member"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    namespace: text("namespace").notNull(),
    description: text("description").notNull().default(""),
    targetVersion: text("target_version").notNull(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id),
    vfsSnapshot: jsonb("vfs_snapshot").$type<StoredSnapshot>().notNull(),
    storageBytes: integer("storage_bytes"),
    selectedPath: text("selected_path"),
    revision: uuid("revision").defaultRandom().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("projects_owner_updated_idx").on(table.ownerId, table.updatedAt)],
);

export const projectSnapshots = pgTable("project_snapshots", {
  id: uuid("id").defaultRandom().primaryKey(),
  projectId: uuid("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  label: text("label").notNull(),
  vfsSnapshot: jsonb("vfs_snapshot").$type<VfsSnapshot>().notNull(),
  createdBy: uuid("created_by")
    .notNull()
    .references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const aiRequests = pgTable(
  "ai_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    activeUntil: timestamp("active_until", { withTimezone: true }),
  },
  (table) => [index("ai_requests_user_started_idx").on(table.userId, table.startedAt)],
);

export const aiMessages = pgTable("ai_messages", {
  id: uuid("id").defaultRandom().primaryKey(),
  projectId: uuid("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id),
  role: text("role", { enum: ["user", "assistant"] }).notNull(),
  content: text("content").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
