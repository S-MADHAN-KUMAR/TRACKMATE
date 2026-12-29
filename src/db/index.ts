import type { BatchItem } from "drizzle-orm/batch";
import type { NeonDatabase } from "drizzle-orm/neon-serverless";
import * as schema from "./schema";

export type Db = NeonDatabase<typeof schema>;

const store = globalThis as unknown as { __trackmateDb?: Promise<Db> };

async function connect(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { Pool } = await import("@neondatabase/serverless");
    const { drizzle } = await import("drizzle-orm/neon-serverless");
    const pool = new Pool({
      connectionString: url,
      max: 10,
      // Opening a connection takes several network trips, so keep idle ones for just under Neon's 5-minute auto-suspend.
      idleTimeoutMillis: 4 * 60_000,
      connectionTimeoutMillis: 15_000,
    });
    // Neon closes idle connections; without a listener that would crash the process.
    pool.on("error", (e: Error) => console.error("Database pool error:", e.message));
    return drizzle(pool, { schema });
  }
  const dir = process.env.LOCAL_DB_DIR;
  if (dir) {
    const { PGlite } = await import("@electric-sql/pglite");
    const { drizzle } = await import("drizzle-orm/pglite");
    if (!dir.includes("://")) (await import("node:fs")).mkdirSync(dir, { recursive: true });
    return drizzle(new PGlite(dir), { schema }) as unknown as Db;
  }
  throw new Error("Set DATABASE_URL to your Neon connection string (see .env.example).");
}

/** Connects on first use, so importing this file during `next build` never opens a connection. */
export function getDb(): Promise<Db> {
  store.__trackmateDb ??= connect().catch((e) => {
    store.__trackmateDb = undefined;
    throw e;
  });
  return store.__trackmateDb;
}

/**
 * Runs several writes as one all-or-nothing transaction. On Neon they travel in a single HTTP request,
 * where an ordinary transaction needs a network trip per statement. Later statements can see the effects
 * of earlier ones, but their values cannot depend on earlier results in JavaScript.
 */
export async function atomic(build: (q: Db) => BatchItem<"pg">[]): Promise<unknown[]> {
  if (process.env.DATABASE_URL) {
    const { neon } = await import("@neondatabase/serverless");
    const { drizzle } = await import("drizzle-orm/neon-http");
    const http = drizzle(neon(process.env.DATABASE_URL), { schema });
    return http.batch(build(http as unknown as Db) as [BatchItem<"pg">, ...BatchItem<"pg">[]]);
  }
  return (await getDb()).transaction(async (tx) => {
    const results: unknown[] = [];
    for (const query of build(tx as unknown as Db)) results.push(await query);
    return results;
  });
}

/** Opens a few connections ahead of the first visitor. */
export async function warmUp() {
  const db = await getDb();
  await Promise.all(Array.from({ length: 4 }, () => db.execute("select 1")));
}
