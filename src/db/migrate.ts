import { getDb } from "./index";

export async function runMigrations() {
  const db = await getDb();
  const opts = { migrationsFolder: "drizzle" };
  if (process.env.DATABASE_URL) {
    await (await import("drizzle-orm/neon-serverless/migrator")).migrate(db, opts);
  } else {
    await (await import("drizzle-orm/pglite/migrator")).migrate(db as never, opts);
  }
}
