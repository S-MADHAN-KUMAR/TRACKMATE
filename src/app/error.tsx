"use client";
import { Logo } from "@/components/icons";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-[var(--fy-bg)] p-6 text-center">
      <div className="panel w-full max-w-md p-8">
        <div className="mb-5 flex justify-center"><Logo size={34} /></div>
        <h1 className="text-[24px] font-semibold tracking-[-0.03em]">This page didn’t load</h1>
        <p className="mt-2 text-[var(--fy-muted-fg)]">The server hit a problem. Your work is safe.</p>
        <button className="btn btn-primary mt-6 h-11 px-6" onClick={reset}>Try again</button>
      </div>
    </main>
  );
}
