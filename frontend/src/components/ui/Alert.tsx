import { CircleAlert } from "lucide-react";
import type { ReactNode } from "react";

// Status by icon plus text, a full hairline border, never a one-sided coloured bar (CLAUDE.md rule 6).
export function Alert({ children }: { children: ReactNode }) {
  return (
    <div
      role="alert"
      className="flex gap-3 rounded-md border border-feedback-error bg-feedback-error-subtle p-4 text-sm text-feedback-error"
    >
      <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <div>{children}</div>
    </div>
  );
}
