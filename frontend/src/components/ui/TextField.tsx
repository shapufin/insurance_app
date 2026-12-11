import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from "react";
import { CircleAlert } from "lucide-react";
import { cn } from "../../lib/cn";

type Props = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  labelClassName?: string;
  error?: string;
  hint?: ReactNode;
};

const inputBase =
  "block h-control w-full min-w-0 rounded-md border bg-surface px-3 text-sm text-text-primary sm:h-control-md " +
  "placeholder:text-text-muted " +
  "transition-colors duration-fast ease-standard motion-reduce:transition-none " +
  "focus-visible:border-focus-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring-halo " +
  "disabled:cursor-not-allowed disabled:opacity-60";

export const TextField = forwardRef<HTMLInputElement, Props>(function TextField(
  { label, labelClassName, error, hint, className, id, "aria-describedby": ariaDescribedBy, ...rest },
  ref,
) {
  const generated = useId();
  const inputId = id ?? generated;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;
  const describedBy = [error ? errorId : null, hint ? hintId : null, ariaDescribedBy || null]
    .filter(Boolean)
    .join(" ");
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <label htmlFor={inputId} className={cn("text-sm font-medium text-text-primary", labelClassName)}>
        {label}
      </label>
      <input
        ref={ref}
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className={cn(
          inputBase,
          error ? "border-feedback-destructive" : "border-border-strong hover:border-border-hover",
          className,
        )}
        {...rest}
      />
      {hint ? (
        <p id={hintId} className="text-sm text-text-secondary">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="flex items-start gap-2 text-sm text-feedback-destructive">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
});
