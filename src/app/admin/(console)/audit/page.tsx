import { Ago } from "@/components/ui";
import { adminAuditCached } from "@/lib/cached";
import { requireAdmin } from "@/lib/session";

export const metadata = { title: "Audit log" };

export default async function Page() {
  const rows = await adminAuditCached(await requireAdmin());
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[26px] font-semibold leading-[1.12] tracking-[-0.03em] sm:text-[30px]">Audit log</h1>
        <p className="mt-1 text-[14.5px] text-[var(--fy-muted-fg)]">The last 100 changes made by admins.</p>
      </div>
      {rows.length ? (
        <div className="panel overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-[var(--fy-border)]">
                <th className="th">When</th>
                <th className="th">Who</th>
                <th className="th">Action</th>
                <th className="th">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--fy-border)]">
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-[var(--fy-muted)]/50">
                  <td className="td whitespace-nowrap text-[var(--fy-muted-fg)]"><Ago date={r.createdAt} /></td>
                  <td className="td font-medium">{r.actorName ?? "Command line"}</td>
                  <td className="td">{r.action}</td>
                  <td className="td text-[var(--fy-muted-fg)]">{Object.entries(r.detail).map(([k, v]) => `${k}: ${v}`).join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="panel p-8 text-center text-[var(--fy-muted-fg)]">Nothing recorded yet.</div>
      )}
    </div>
  );
}
