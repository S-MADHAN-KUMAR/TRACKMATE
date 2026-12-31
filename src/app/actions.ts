"use server";

import { updateTag } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { DAILY_TAG, ISSUES_TAG, META_TAG } from "@/lib/cached";
import { AppError, type Result } from "@/lib/errors";
import * as admin from "@/lib/services/admin";
import * as auth from "@/lib/services/auth";
import * as dailyUpdates from "@/lib/services/daily-updates";
import * as issues from "@/lib/services/issues";
import * as projects from "@/lib/services/projects";
import { clientIp, endSession, getSessionToken, requireAdmin, requireSession, requireUser, startSession } from "@/lib/session";


/**
 * Turns expected failures into messages, and hides the details of unexpected ones.
 * On success, any tag makes the browser drop its cached pages and redraw the current one;
 * META_TAG also clears the server's cached people, projects and labels, plus ISSUES_TAG because views embed them.
 */
async function run<T>(fn: () => Promise<T>, tag: typeof ISSUES_TAG | typeof META_TAG | typeof DAILY_TAG | null = ISSUES_TAG): Promise<Result<T>> {
  try {
    const data = await fn();
    if (tag === META_TAG) {
      updateTag(META_TAG);
      updateTag(ISSUES_TAG);
    } else if (tag) {
      updateTag(tag);
    }
    return { ok: true, data };
  } catch (e) {
    unstable_rethrow(e);
    if (e instanceof AppError) return { ok: false, error: e.message };
    if (e instanceof z.ZodError) return { ok: false, error: e.issues[0].message };
    console.error(e);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}

const str = z.string().max(500);

// --- Sign-in and passwords ---

export async function signIn(area: "team" | "admin", identifier: string, password: string) {
  return run(async () => {
    const user = await auth.authenticate(str.parse(identifier), str.parse(password), await clientIp());
    if (area === "admin" && user.role !== "admin") throw new AppError("Wrong username or password.");
    if (area !== "admin" && user.role === "admin") throw new AppError("This is an admin account. Use the admin sign-in page.");
    await startSession(user);
    after(auth.deleteExpired);
    redirect(user.mustChangePassword ? "/change-password" : area === "admin" ? "/admin" : "/");
  });
}

export async function signOut() {
  const user = await requireSession();
  await endSession();
  redirect(user.role === "admin" ? "/admin/login" : "/login");
}

export async function changePassword(current: string, next: string) {
  return run(async () => {
    const user = await requireSession();
    await auth.changePassword(user.id, str.parse(current), str.parse(next), await getSessionToken());
  });
}

export async function requestReset(identifier: string) {
  return run(async () => auth.requestReset(str.parse(identifier), await clientIp()), null);
}

export async function resetPassword(token: string, next: string) {
  return run(async () => auth.resetPassword(str.parse(token), str.parse(next), await clientIp()), null);
}

export async function updateProfile(input: Parameters<typeof admin.updateProfile>[1]) {
  return run(async () => admin.updateProfile(await requireUser(), input), META_TAG);
}

// --- Issues ---

export async function createIssue(input: Parameters<typeof issues.createIssue>[1]) {
  return run(async () => issues.createIssue(await requireUser(), input));
}
export async function updateIssue(id: string, patch: Parameters<typeof issues.updateIssue>[2]) {
  return run(async () => issues.updateIssue(await requireUser(), id, patch));
}
export async function deleteIssue(id: string) {
  return run(async () => issues.deleteIssue(await requireUser(), id));
}
export async function addComment(issueId: string, body: string) {
  return run(async () => issues.addComment(await requireUser(), issueId, body));
}
export async function deleteComment(id: string) {
  return run(async () => issues.deleteComment(await requireUser(), id));
}
export async function markRead(issueId?: string) {
  return run(async () => issues.markRead(await requireUser(), issueId));
}

// --- Projects ---

export async function saveProject(id: string | null, input: Parameters<typeof projects.saveProject>[2]) {
  return run(async () => projects.saveProject(await requireUser(), id, input), META_TAG);
}
export async function deleteProject(id: string) {
  return run(async () => projects.deleteProject(await requireUser(), id), META_TAG);
}

// --- Admin ---

export async function createUser(input: Parameters<typeof admin.createUser>[1], password?: string) {
  return run(async () => admin.createUser(await requireAdmin(), input, password), META_TAG);
}
export async function updateUser(id: string, input: Parameters<typeof admin.updateUser>[2]) {
  return run(async () => admin.updateUser(await requireAdmin(), id, input), META_TAG);
}
export async function issueResetLink(userId: string) {
  return run(async () => admin.issueResetLink(await requireAdmin(), userId));
}
export async function dismissReset(userId: string) {
  return run(async () => admin.dismissReset(await requireAdmin(), userId));
}
export async function saveTeam(id: string | null, input: Parameters<typeof admin.saveTeam>[2]) {
  return run(async () => admin.saveTeam(await requireAdmin(), id, input), META_TAG);
}
export async function setTeamArchived(id: string, archived: boolean) {
  return run(async () => admin.setTeamArchived(await requireAdmin(), id, z.boolean().parse(archived)), META_TAG);
}
export async function saveLabel(id: string | null, input: Parameters<typeof admin.saveLabel>[2]) {
  return run(async () => admin.saveLabel(await requireAdmin(), id, input), META_TAG);
}
export async function deleteLabel(id: string) {
  return run(async () => admin.deleteLabel(await requireAdmin(), id), META_TAG);
}

// --- Daily work updates ---

export async function saveDailyUpdate(input: Parameters<typeof dailyUpdates.saveDailyUpdate>[1]) {
  return run(async () => {
    const user = await requireUser();
    if (user.role === "admin") throw new AppError("Daily updates are for team members only.");
    return dailyUpdates.saveDailyUpdate(user, input);
  }, DAILY_TAG);
}
export async function deleteDailyUpdate(workDate: string) {
  return run(async () => {
    const user = await requireUser();
    if (user.role === "admin") throw new AppError("Daily updates are for team members only.");
    return dailyUpdates.deleteDailyUpdate(user, workDate);
  }, DAILY_TAG);
}
