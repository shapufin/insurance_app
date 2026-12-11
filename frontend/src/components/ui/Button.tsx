import { forwardRef, type AnchorHTMLAttributes, type ButtonHTMLAttributes, type ElementType, type Ref } from "react";
import { Slot } from "radix-ui";
import { LoaderCircle } from "lucide-react";
import { cn } from "../../lib/cn";

type Variant = "primary" | "secondary" | "ghost" | "destructive";
type Size = "sm" | "md" | "lg" | "icon";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  href?: string;
  loading?: boolean;
  variant?: Variant;
  size?: Size;
  align?: "center" | "start";
  asChild?: boolean;
};

const variants: Record<Variant, string> = {
  primary:
    "bg-action-primary text-action-primary-text hover:bg-action-primary-hover active:bg-action-primary-active",
  secondary:
    "border border-border bg-surface text-text-primary hover:bg-surface-subtle active:bg-border",
  ghost: "text-text-secondary hover:bg-surface-subtle hover:text-text-primary active:bg-border",
  destructive:
    "bg-feedback-destructive text-action-destructive-text hover:bg-feedback-destructive-hover active:bg-feedback-destructive-active",
};

// Heights: --control-height (2.75rem) at base for touch, the mockup step-down from sm: up.
const sizes: Record<Size, string> = {
  sm: "h-control gap-2 px-3 text-xs sm:h-control-sm",
  md: "h-control gap-2 px-4 text-sm sm:h-control-md",
  lg: "h-control gap-2 px-5 text-sm sm:h-control-lg",
  icon: "size-control p-0 sm:size-control-md",
};

// Eight states: default, hover, focus-visible, active, disabled, loading (aria-busy, spinner, full strength),
// error and selected do not apply to buttons. Colour and size come from tokens only.
export const Button = forwardRef<HTMLButtonElement, Props>(function Button(
  { loading = false, variant = "primary", size = "md", align = "center", asChild = false, className, children, disabled, type, href, ...rest },
  ref,
) {
  const Comp: ElementType = asChild ? Slot.Root : "button";
  const classNames = cn(
    "inline-flex items-center rounded-lg font-medium",
    align === "start" ? "justify-start" : "justify-center",
    "transition-all duration-fast ease-standard motion-reduce:transition-none",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface-page",
    "disabled:cursor-not-allowed disabled:opacity-50",
    variants[variant],
    sizes[size],
    className,
  );
  // Slot needs exactly one element child, so the loading spinner only exists on the button branch.
  if (asChild) {
    return (
      <Comp ref={ref} className={classNames} {...rest}>
        {children}
      </Comp>
    );
  }
  if (href) {
    return (
      <a
        ref={ref as unknown as Ref<HTMLAnchorElement>}
        href={disabled || loading ? undefined : href}
        aria-disabled={disabled || loading || undefined}
        aria-busy={loading || undefined}
        className={classNames}
        {...(rest as AnchorHTMLAttributes<HTMLAnchorElement>)}
      >
        {loading ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" /> : null}
        {children}
      </a>
    );
  }
  return (
    <Comp
      ref={ref}
      type={type ?? "button"}
      aria-busy={loading || undefined}
      disabled={disabled || loading}
      className={classNames}
      {...rest}
    >
      {loading ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" /> : null}
      {children}
    </Comp>
  );
});
