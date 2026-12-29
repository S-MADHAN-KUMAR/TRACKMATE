import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createSession, destroySession, findSessionUser } from "./services/auth";

const COOKIE = "tm_session";

export const getSessionToken = async () => (await cookies()).get(COOKIE)?.value;

export const getSessionUser = cache(async () => {
  const token = await getSessionToken();
  return token ? findSessionUser(token) : null;
});

/** Signed in, but possibly still holding a temporary password. Only for the change-password step. */
export async function requireSession() {
  return (await getSessionUser()) ?? redirect("/login");
}

export async function requireUser() {
  const user = await requireSession();
  if (user.mustChangePassword) redirect("/change-password");
  return user;
}

export async function requireAdmin() {
  const user = await getSessionUser();
  if (!user) redirect("/admin/login");
  if (user.role !== "admin") redirect("/");
  if (user.mustChangePassword) redirect("/change-password");
  return user;
}

export async function startSession(user: { id: string; role: "admin" | "member" }) {
  const { token, expiresAt } = await createSession(user);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", expires: expiresAt,
  });
}

export async function endSession() {
  const token = await getSessionToken();
  if (token) await destroySession(token);
  (await cookies()).delete(COOKIE);
}

export async function clientIp() {
  const h = await headers();
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
}
