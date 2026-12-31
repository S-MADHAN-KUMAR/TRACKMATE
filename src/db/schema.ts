import { sql } from "drizzle-orm";
import {
  boolean, date, doublePrecision, index, integer, jsonb, pgEnum, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid,
} from "drizzle-orm/pg-core";

export const roleEnum = pgEnum("role", ["admin", "member"]);
export const statusEnum = pgEnum("issue_status", ["backlog", "todo", "in_progress", "in_review", "done", "canceled"]);
export const projectStatusEnum = pgEnum("project_status", ["planned", "active", "paused", "completed"]);
export const dailyUpdateStatusEnum = pgEnum("daily_update_status", ["work", "leave"]);

const id = () => uuid("id").primaryKey().defaultRandom();
const ts = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => ts("created_at").notNull().defaultNow();

// Usernames and emails are always stored lowercase, so plain unique indexes are case-insensitive in effect.
export const users = pgTable("users", {
  id: id(),
  username: text("username").notNull().unique(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  avatarUrl: text("avatar_url"),
  gender: text("gender").$type<"male" | "female">(),
  passwordHash: text("password_hash").notNull(),
  role: roleEnum("role").notNull().default("member"),
  active: boolean("active").notNull().default(true),
  mustChangePassword: boolean("must_change_password").notNull().default(false),
  createdAt: createdAt(),
});

// Only SHA-256 hashes of session and reset tokens are stored; a database leak does not expose live tokens.
export const sessions = pgTable("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: ts("expires_at").notNull(),
  createdAt: createdAt(),
}, (t) => [index("sessions_user_idx").on(t.userId), index("sessions_expires_idx").on(t.expiresAt)]);

export const resetRequests = pgTable("reset_requests", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
});

export const resetTokens = pgTable("reset_tokens", {
  tokenHash: text("token_hash").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: ts("expires_at").notNull(),
}, (t) => [index("reset_tokens_user_idx").on(t.userId)]);

export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  resetAt: ts("reset_at").notNull(),
});

export const teams = pgTable("teams", {
  id: id(),
  name: text("name").notNull(),
  key: text("key").notNull().unique(),
  color: text("color").notNull(),
  nextNumber: integer("next_number").notNull().default(1),
  archived: boolean("archived").notNull().default(false),
  createdAt: createdAt(),
});

export const teamMembers = pgTable("team_members", {
  teamId: uuid("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.teamId, t.userId] }), index("team_members_user_idx").on(t.userId)]);

export const projects = pgTable("projects", {
  id: id(),
  teamId: uuid("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  status: projectStatusEnum("status").notNull().default("planned"),
  targetDate: date("target_date"),
  createdAt: createdAt(),
}, (t) => [index("projects_team_idx").on(t.teamId)]);

export const labels = pgTable("labels", {
  id: id(),
  name: text("name").notNull().unique(),
  color: text("color").notNull(),
});

export const issues = pgTable("issues", {
  id: id(),
  teamId: uuid("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
  number: integer("number").notNull(),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  status: statusEnum("status").notNull().default("todo"),
  priority: integer("priority").notNull().default(0),
  assigneeId: uuid("assignee_id").references(() => users.id, { onDelete: "set null" }),
  creatorId: uuid("creator_id").references(() => users.id, { onDelete: "set null" }),
  projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
  dueDate: date("due_date"),
  sortOrder: doublePrecision("sort_order").notNull(),
  createdAt: createdAt(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
}, (t) => [
  uniqueIndex("issues_team_number_idx").on(t.teamId, t.number),
  index("issues_board_idx").on(t.teamId, t.status, t.sortOrder),
  index("issues_assignee_idx").on(t.assigneeId, t.status),
  index("issues_project_idx").on(t.projectId),
  index("issues_search_idx").using("gin", sql`to_tsvector('simple', ${t.title})`),
]);

export const issueLabels = pgTable("issue_labels", {
  issueId: uuid("issue_id").notNull().references(() => issues.id, { onDelete: "cascade" }),
  labelId: uuid("label_id").notNull().references(() => labels.id, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.issueId, t.labelId] }), index("issue_labels_label_idx").on(t.labelId)]);

export const comments = pgTable("comments", {
  id: id(),
  issueId: uuid("issue_id").notNull().references(() => issues.id, { onDelete: "cascade" }),
  authorId: uuid("author_id").references(() => users.id, { onDelete: "set null" }),
  body: text("body").notNull(),
  createdAt: createdAt(),
}, (t) => [index("comments_issue_idx").on(t.issueId, t.createdAt)]);

export const activity = pgTable("activity", {
  id: id(),
  issueId: uuid("issue_id").notNull().references(() => issues.id, { onDelete: "cascade" }),
  actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
  text: text("text").notNull(),
  createdAt: createdAt(),
}, (t) => [index("activity_issue_idx").on(t.issueId, t.createdAt)]);

export const notifications = pgTable("notifications", {
  id: id(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  issueId: uuid("issue_id").notNull().references(() => issues.id, { onDelete: "cascade" }),
  actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
  text: text("text").notNull(),
  readAt: ts("read_at"),
  createdAt: createdAt(),
}, (t) => [
  index("notifications_user_idx").on(t.userId, t.createdAt),
  index("notifications_unread_idx").on(t.userId).where(sql`${t.readAt} is null`),
]);

export const auditLog = pgTable("audit_log", {
  id: id(),
  actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
  action: text("action").notNull(),
  detail: jsonb("detail").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: createdAt(),
}, (t) => [index("audit_created_idx").on(t.createdAt)]);

// One daily work log or leave entry per user per calendar date.
// Saturdays and Sundays default to leave in the UI/reports unless explicitly saved as work.
export const dailyUpdates = pgTable("daily_updates", {
  id: id(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  workDate: date("work_date").notNull(),
  status: dailyUpdateStatusEnum("status").notNull().default("work"),
  content: text("content").notNull().default(""),
  blockers: text("blockers").notNull().default(""),
  noteColor: text("note_color").notNull().default("yellow"),
  createdAt: createdAt(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
}, (t) => [
  uniqueIndex("daily_updates_user_date_idx").on(t.userId, t.workDate),
  index("daily_updates_date_idx").on(t.workDate),
]);
