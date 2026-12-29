import { cn } from "@/lib/utils";

export const Component = ({ className }: { className?: string }) => {
  return (
    <div role="status" aria-label="Loading" className={cn("inline-flex items-center justify-center", className)}>
      <div className="loader" aria-hidden="true">
        <svg viewBox="0 0 80 80">
          <circle r="32" cy="40" cx="40" />
        </svg>
      </div>

      <div className="loader triangle" aria-hidden="true">
        <svg viewBox="0 0 86 80">
          <polygon points="43 8 79 72 7 72" />
        </svg>
      </div>

      <div className="loader" aria-hidden="true">
        <svg viewBox="0 0 80 80">
          <rect height="64" width="64" y="8" x="8" />
        </svg>
      </div>

      <span className="sr-only">Loading…</span>
    </div>
  );
};

export const Loader2 = Component;

export function AppLoader({ fullScreen = false, className }: { fullScreen?: boolean; className?: string }) {
  return (
    <div
      className={cn(
        "flex w-full items-center justify-center",
        fullScreen ? "min-h-dvh bg-[var(--fy-bg)]" : "min-h-[50vh] py-16",
        className,
      )}
    >
      <Component />
    </div>
  );
}
