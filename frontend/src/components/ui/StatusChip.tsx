import type { LucideIcon } from "lucide-react";
import { cn } from "../../lib/cn";

type Tone = "success" | "warning" | "error" | "neutral";

const tones: Record<Tone, string> = {
  success: "text-feedback-success",
  warning: "text-feedback-warning",
  error: "text-feedback-error",
  neutral: "text-text-secondary",
};

type Props = {
  tone?: Tone;
  icon: LucideIcon;
  children: React.ReactNode;
  className?: string;
};

// One status chip for submission status, user active state and email delivery.
// Icon plus text, tone colour only: no fill, no one-sided border (house rule).
export function StatusChip({ tone = "neutral", icon: Icon, children, className }: Props) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs font-medium", tones[tone], className)}>
      <Icon aria-hidden="true" className="size-3.5 shrink-0" />
      {children}
    </span>
  );
}
