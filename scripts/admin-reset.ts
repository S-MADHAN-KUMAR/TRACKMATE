// Recovery path for a locked-out admin: prints a temporary password that must be changed at next sign-in.
import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { getDb } from "../src/db";
import { auditLog, sessions, users } from "../src/db/schema";
import { hashPassword } from "../src/lib/crypto";

async function main() {
  const username = (process.argv[2] ?? process.env.ADMIN_USERNAME ?? "").toLowerCase();
  const db = await getDb();
  const password = randomBytes(12).toString("base64url");
  const [user] = await db.update(users)
    .set({ passwordHash: await hashPassword(password), mustChangePassword: true, active: true })
    .where(and(eq(users.username, username), eq(users.role, "admin"))).returning();
  if (!user) throw new Error(`No admin named "${username}". Usage: npm run admin:reset -- <username>`);
  await db.delete(sessions).where(eq(sessions.userId, user.id));
  await db.insert(auditLog).values({ action: "Admin password reset from command line", detail: { user: user.username } });
  console.log(`Temporary password for ${user.username}: ${password}`);
}
main().then(() => process.exit(0), (e) => { console.error(e.message); process.exit(1); });
