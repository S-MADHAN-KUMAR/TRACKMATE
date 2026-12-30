"use client";
import Link from "next/link";
import { useRef, useState } from "react";

/**
 * A link that loads its page once the pointer rests on it, so the page is usually ready by the time of the click.
 * `shell` also prefetches the loading skeleton up front; use it for a few fixed links, not for long lists.
 */
export function FastLink({ shell, ...props }: { shell?: boolean } & Omit<React.ComponentProps<typeof Link>, "prefetch">) {
  const [likely, setLikely] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // The short wait skips links the pointer only passes over.
  const hint = () => { timer.current = setTimeout(() => setLikely(true), 30); };
  const cancel = () => clearTimeout(timer.current);
  return <Link {...props} prefetch={likely ? true : shell ? null : false} onMouseEnter={hint} onMouseLeave={cancel} onFocus={hint} onBlur={cancel} onTouchStart={() => setLikely(true)} />;
}
