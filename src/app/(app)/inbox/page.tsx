import { markRead } from "@/app/actions";
import { FastLink } from "@/components/fast-link";
import { Avatar, StatusIcon } from "@/components/icons";
import { Ago } from "@/components/ui";
import { inboxCached } from "@/lib/cached";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Inbox" };

export default async function Inbox() {
  const items = await inboxCached(await requireUser());
  const unreadCount = items.filter((i) => !i.readAt).length;

  return (
    <div className="w-full">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-semibold leading-[1.12] tracking-[-0.03em] sm:text-[30px]">Inbox</h1>
          <p className="mt-1 text-[14.5px] text-[var(--fy-muted-fg)]">
            {unreadCount ? `${unreadCount} unread ${unreadCount === 1 ? "update" : "updates"} across your teams.` : "Assignments, mentions, comments and status changes show up here."}
          </p>
        </div>
        {unreadCount > 0 ? (
          <form action={async () => { "use server"; await markRead(); }}>
            <button className="btn fy-ghost h-9 px-3.5">Mark all as read</button>
          </form>
        ) : null}
      </div>

      {items.length ? (
        <ul className="panel divide-y divide-[var(--fy-border)] overflow-hidden">
          {items.map((n) => (
            <li key={n.id}>
              <FastLink
                href={`/issue/${n.teamKey}-${n.number}`}
                className={`flex items-center gap-3.5 px-4 py-3 transition-colors hover:bg-[var(--fy-muted)] ${!n.readAt ? "bg-[var(--fy-soft)]/70" : ""}`}
              >
                <Avatar name={n.actorName ?? "Former user"} src={n.actorAvatarUrl} size={36} />
                <div className="min-w-0 flex-1">
                  <p className={`truncate text-[14.5px] ${n.readAt ? "font-medium" : "font-semibold"}`}>{n.title}</p>
                  <p className="mt-0.5 truncate text-[13px] text-[var(--fy-muted-fg)]">
                    <span className="font-medium text-[var(--fy-fg)]">{n.actorName ?? "Former user"}</span> {n.text} ·{" "}
                    <span className="tabular-nums">{n.teamKey}-{n.number}</span> · <Ago date={n.createdAt} />
                  </p>
                </div>
                <StatusIcon status={n.status} />
                {!n.readAt ? <span role="img" aria-label="Unread" className="size-2.5 shrink-0 rounded-full bg-[var(--fy-rose)]" /> : null}
              </FastLink>
            </li>
          ))}
        </ul>
      ) : (
        <div className="panel p-8 text-center">
          <p className="text-[14.5px] text-[var(--fy-muted-fg)]">You’re all caught up.</p>
        </div>
      )}
    </div>
  );
}
