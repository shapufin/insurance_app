import type { ReactNode } from "react";
import { cn } from "../../lib/cn";
import { Button } from "./Button";

type Props = {
  label: string;
  icon: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  destructive?: boolean;
  className?: string;
};

// Square icon-only button on Button size="icon". `label` is the required accessible
// name (aria-label + title). aria-disabled, not disabled: a disabled button drops
// keyboard focus, so the user loses their place.
export function IconButton({ label, icon, onClick, disabled, destructive, className }: Props) {
  return (
    <Button
      size="icon"
      variant="secondary"
      aria-label={label}
      title={label}
      aria-disabled={disabled || undefined}
      onClick={() => {
        if (!disabled) onClick();
      }}
      className={cn(
        "aria-disabled:cursor-not-allowed aria-disabled:opacity-50",
        destructive && "text-feedback-error!",
        className,
      )}
    >
      {icon}
    </Button>
  );
}
