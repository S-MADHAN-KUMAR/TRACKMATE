import { eq } from "drizzle-orm";
import { getDb } from "../src/db";
import { runMigrations } from "../src/db/migrate";
import { labels, users } from "../src/db/schema";
import { hashPassword } from "../src/lib/crypto";
import { newUserSchema, passwordSchema } from "../src/lib/validation";

async function main() {
  console.log(process.env.DATABASE_URL ? "Using Neon (DATABASE_URL)" : `Using local database (${process.env.LOCAL_DB_DIR})`);
  await runMigrations();
  console.log("Schema is up to date.");
  const db = await getDb();

  const [admin] = await db.select().from(users).where(eq(users.role, "admin")).limit(1);
  if (admin) {
    console.log(`Admin "${admin.username}" already exists; left unchanged.`);
  } else {
    const { ADMIN_USERNAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
    const who = newUserSchema.pick({ username: true, email: true, name: true })
      .parse({ username: ADMIN_USERNAME, email: ADMIN_EMAIL, name: ADMIN_USERNAME });
    const passwordHash = await hashPassword(passwordSchema.parse(ADMIN_PASSWORD));
    await db.insert(users).values({ ...who, passwordHash, role: "admin" });
    await db.insert(labels).values([
      { name: "Bug", color: "#d1453b" }, { name: "Feature", color: "#2f7d5b" }, { name: "Improvement", color: "#3b6fb6" },
    ]).onConflictDoNothing();
    console.log(`Created admin "${who.username}".`);
  }
}
main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
