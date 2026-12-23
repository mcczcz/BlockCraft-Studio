import type { VfsSnapshot } from "@mc-studio/bedrock";
import { isNotNull } from "drizzle-orm";
import {
  bigint,
  boolean,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  type PgTableExtraConfigValue,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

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
    storageBytes: bigint("storage_bytes", { mode: "number" }),
    historyBytes: bigint("history_bytes", { mode: "number" }),
    selectedPath: text("selected_path"),
    currentCommitId: uuid("current_commit_id"),
    revision: uuid("revision").defaultRandom().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table): PgTableExtraConfigValue[] => [
    index("projects_owner_updated_idx").on(table.ownerId, table.updatedAt),
    foreignKey({
      name: "projects_current_commit_fk",
      columns: [table.currentCommitId],
      foreignColumns: [projectCommits.id],
    }).onDelete("set null"),
  ],
);

export const projectFiles = pgTable(
  "project_files",
  {
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    path: text("path").notNull(),
    kind: text("kind", { enum: ["text", "binary"] }).notNull(),
    content: text("content"),
    assetKey: text("asset_key"),
  },
  (table) => [
    primaryKey({ columns: [table.projectId, table.path], name: "project_files_pk" }),
    index("project_files_asset_idx").on(table.assetKey).where(isNotNull(table.assetKey)),
  ],
);

export const projectCommits = pgTable(
  "project_commits",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
    parentId: uuid("parent_id"),
    message: text("message").notNull(),
    projectName: text("project_name").notNull(),
    namespace: text("namespace").notNull(),
    selectedPath: text("selected_path"),
    fullSnapshot: boolean("full_snapshot").notNull().default(true),
    createdBy: uuid("created_by").notNull().references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("project_commits_project_created_idx").on(table.projectId, table.createdAt)],
);

export const projectCommitChanges = pgTable(
  "project_commit_changes",
  {
    commitId: uuid("commit_id").notNull().references(() => projectCommits.id, { onDelete: "cascade" }),
    path: text("path").notNull(),
    kind: text("kind", { enum: ["text", "binary"] }),
    content: text("content"),
    assetKey: text("asset_key"),
    deleted: boolean("deleted").notNull().default(false),
  },
  (table) => [
    primaryKey({ columns: [table.commitId, table.path], name: "project_commit_changes_pk" }),
    index("project_commit_changes_asset_idx").on(table.assetKey).where(isNotNull(table.assetKey)),
  ],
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
