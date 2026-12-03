import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "../../lib/cn";
import { Button } from "./Button";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string;
  icon: ReactNode;
  destructive?: boolean;
};

// Square icon-only button on Button size="icon". `label` is the required accessible
// name (aria-label + title). aria-disabled, not disabled: a disabled button drops
// keyboard focus, so the user loses their place.
export function IconButton({ label, icon, onClick, disabled, destructive, className, ...rest }: Props) {
  return (
    <Button
      size="icon"
      variant="secondary"
      aria-disabled={disabled || undefined}
      {...rest}
      aria-label={label}
      title={label}
      onClick={(event) => {
        if (!disabled) onClick?.(event);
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
