import { forwardRef, type ButtonHTMLAttributes } from "react";
import { LoaderCircle } from "lucide-react";
import { cn } from "../../lib/cn";

type Variant = "primary" | "secondary" | "ghost" | "destructive";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  loading?: boolean;
  variant?: Variant;
};

const variants: Record<Variant, string> = {
  primary:
    "bg-action-primary text-action-primary-text hover:bg-action-primary-hover active:bg-action-primary-active",
  secondary:
    "border border-border-strong bg-surface text-text-primary hover:bg-surface-subtle active:bg-border",
  ghost: "text-text-primary hover:bg-surface-subtle active:bg-border",
  destructive:
    "bg-feedback-destructive text-action-destructive-text hover:bg-feedback-destructive-hover active:bg-feedback-destructive-active",
};

// Eight states: default, hover, focus-visible, active, disabled, loading (aria-busy, spinner, full strength),
// error and selected do not apply to buttons. Colour and size come from tokens only.
export const Button = forwardRef<HTMLButtonElement, Props>(function Button(
  { loading = false, variant = "primary", className, children, disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type="button"
      aria-busy={loading || undefined}
      disabled={disabled || loading}
      className={cn(
        "inline-flex min-h-control items-center justify-center gap-2 rounded-md px-4 text-sm font-medium",
        "transition-colors duration-fast ease-standard motion-reduce:transition-none",
        "focus-visible:outline-(length:--width-focus-ring) focus-visible:outline-offset-2 focus-visible:outline-focus-ring",
        "active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50",
        variants[variant],
        className,
      )}
      {...rest}
    >
      {loading ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" /> : null}
      {children}
    </button>
  );
});
