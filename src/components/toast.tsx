"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { Result } from "@/lib/errors";

type Toast = { id: number; text: string; bad: boolean } | null;
const Ctx = createContext<(text: string, bad?: boolean) => void>(() => {});
export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<Toast>(null);
  const ref = useRef<HTMLDivElement>(null);
  const show = useCallback((text: string, bad = false) => setToast({ id: Date.now(), text, bad }), []);

  useEffect(() => {
    if (!toast) return;
    try {
      ref.current?.showPopover();
    } catch {
      // Popover might already be shown or unsupported.
    }
    const t = setTimeout(() => setToast(null), 3600);
    return () => clearTimeout(t);
  }, [toast]);

  return (
    <Ctx value={show}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[84px] z-[80] flex justify-center px-4 lg:bottom-6">
        <AnimatePresence>
          {toast ? (
            <motion.div
              key={toast.id}
              ref={ref}
              popover="manual"
              initial={{ opacity: 0, y: 18, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, transition: { duration: 0.25, ease: [0.4, 0, 1, 1] } }}
              transition={{ type: "spring", bounce: 0, duration: 0.4 }}
              className={`pointer-events-auto fixed inset-x-4 bottom-[76px] m-auto w-fit max-w-[min(92vw,420px)] rounded-lg border-0 px-4 py-2.5 text-center text-[14px] font-medium lg:bottom-5 ${
                toast.bad
                  ? "bg-[#9f2525] text-[#fdf2f2] shadow-[0_14px_32px_-12px_rgb(159_37_37/0.55)]"
                  : "bg-[var(--fy-card)] text-[var(--fy-fg)] shadow-[0_0_0_1px_var(--fy-border),0_14px_32px_-12px_rgb(0_0_0/0.45)]"
              }`}
            >
              {toast.text}
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </Ctx>
  );
}

/** Runs a server action and shows its error, if any. Resolves to the data, or undefined on failure. */
export function useAct() {
  const toast = useToast();
  return useCallback(
    async <T,>(action: Promise<Result<T>>, success?: string): Promise<{ data: T } | undefined> => {
      try {
        const r = await action;
        if (!r) return; // The action redirected.
        if (!r.ok) return void toast(r.error, true);
        if (success) toast(success);
        return { data: r.data };
      } catch {
        toast("Could not reach the server. Check your connection and try again.", true);
      }
    },
    [toast],
  );
}
