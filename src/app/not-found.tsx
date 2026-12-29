import Link from "next/link";
import { Logo } from "@/components/icons";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center bg-[var(--fy-bg)] p-6 text-center">
      <div className="panel w-full max-w-md p-8">
        <div className="mb-5 flex justify-center"><Logo size={34} /></div>
        <h1 className="text-[24px] font-semibold tracking-[-0.03em]">We can’t find that page</h1>
        <p className="mt-2 text-[var(--fy-muted-fg)]">It may have been deleted, or you may not have access to its team.</p>
        <Link href="/" className="btn btn-primary mt-6 h-11 px-6">Go to dashboard</Link>
      </div>
    </main>
  );
}
