/** Runs once when a server starts. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || !process.env.DATABASE_URL) return;
  const { warmUp } = await import("./db");
  // Not awaited: the server should start even if the database is briefly unreachable.
  warmUp().catch((e: Error) => console.error("Could not warm up the database:", e.message));
}
