# Trackmate

Issue tracking for teams: boards, lists, projects, labels, comments, mentions and an inbox, with a separate admin console.
Built with Next.js, Drizzle and Neon Postgres.

## Run it

1. `npm install`
2. Copy `.env.example` to `.env.local` and fill in `DATABASE_URL` (Neon's pooled connection string) and the `ADMIN_*` values.
3. `npm run db:setup` creates the tables and the first admin. It is safe to run again.
4. `npm run dev`, then open http://localhost:3000/admin/login

Without `DATABASE_URL`, the app uses an embedded Postgres in `LOCAL_DB_DIR`. Stop the app before running scripts against it.

| Address | For |
| --- | --- |
| `/login` | Team members |
| `/admin/login` | Admins |
| `/admin` | People, teams, labels, reset requests, audit log |

## Passwords

- No email is sent. Adding a person shows a temporary password once; they replace it at first sign-in.
- "Forgot password" files a request on the admin overview. An admin creates a link (one use, 24 hours) and passes it on.
- Admin locked out: `npm run admin:reset -- <username>` prints a temporary password.

## Deploying

Set `DATABASE_URL` on the host and leave `LOCAL_DB_DIR` empty. Run `npm run db:setup` after pulling schema changes.
Serve over HTTPS: the session cookie requires it. Sign-in limits use the client address from `x-real-ip` or
`x-forwarded-for`, so run behind a host or proxy that sets those itself (Vercel does).

## Speed and caching

Distance to the database dominates: every query costs a network trip. **Host the app in the same region as the Neon project.**

- `npm run dev` skips link preloading and compiles pages on demand. Use `npm run build` and `npm start` to judge real speed.
- Sign-in and team access are read from the database on every request and never cached.
- People, projects and labels for pickers are cached on the server (`src/lib/cached.ts`) and cleared when they change in the app.
  Changes made by scripts or another server can take up to 5 minutes to show.
- The browser reuses pages for up to a minute. Any change that person makes clears them.
- `atomic()` in `src/db/index.ts` sends several writes to Neon in one trip. Prefer it to `db.transaction()` for common actions.

## Code

- `src/lib/services`: all data access and permission checks. `access.ts` holds the team access rule.
- `src/app/actions.ts`: server actions, thin wrappers over the services.
- `src/db/schema.ts`: tables. After changing it, run `npm run db:generate`, then `npm run db:setup`.
- `npm test` runs the service tests on an in-memory database; it never touches Neon.
