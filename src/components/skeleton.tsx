import { AppLoader } from "./ui/loader-2";

export function ListSkeleton({ className }: { className?: string }) {
  return <AppLoader className={className} />;
}

export function BoardSkeleton() {
  return <AppLoader />;
}

export function IssueSkeleton() {
  return <AppLoader />;
}
