import { cn } from "../../lib/cn";

// Placeholder block. aria-hidden: the caller pairs it with a visible or screen-reader status text.
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("animate-pulse rounded-md bg-surface-subtle motion-reduce:animate-none", className)}
    />
  );
}
