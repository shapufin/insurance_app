import {
  forwardRef,
  useEffect,
  useId,
  useState,
  type ChangeEvent,
  type ReactNode,
  type TextareaHTMLAttributes,
} from "react";
import { CircleAlert } from "lucide-react";
import { cn } from "../../lib/cn";
import { useMessages } from "../../lib/locale";

type Props = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label: string;
  error?: string;
  hint?: ReactNode;
  // Counter appears automatically when maxLength is set; showCount can turn it off.
  showCount?: boolean;
  autoGrow?: boolean;
  compact?: boolean;
};

// Same anatomy as TextField: label, control, hint, error with icon. The live region only
// announces when the value crosses the warning threshold or reaches its character limit.
export const TextareaField = forwardRef<HTMLTextAreaElement, Props>(function TextareaField(
  { label, error, hint, className, id, "aria-describedby": ariaDescribedBy, showCount, autoGrow = false, compact = false, maxLength, value, defaultValue, onChange, ...rest },
  ref,
) {
  const m = useMessages();
  const generated = useId();
  const inputId = id ?? generated;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;
  const countId = `${inputId}-count`;
  const countDescriptionId = `${inputId}-count-description`;
  const countAnnouncementId = `${inputId}-count-announcement`;
  const counterVisible = showCount ?? maxLength !== undefined;
  const describedBy = [error ? errorId : null, hint ? hintId : null, counterVisible ? countDescriptionId : null, ariaDescribedBy || null]
    .filter(Boolean)
    .join(" ");
  const [length, setLength] = useState(() => String(value ?? defaultValue ?? "").length);
  const [announcement, setAnnouncement] = useState("");

  useEffect(() => {
    if (typeof value === "string") {
      setLength(value.length);
      if (maxLength === undefined || value.length <= maxLength * 0.9) setAnnouncement("");
    }
  }, [value, maxLength]);

  const handleChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    const nextLength = event.currentTarget.value.length;
    setLength(nextLength);
    if (maxLength !== undefined && nextLength >= maxLength) {
      setAnnouncement(m.common.limitReached(nextLength, maxLength));
    } else if (maxLength !== undefined && length <= maxLength * 0.9 && nextLength > maxLength * 0.9) {
      setAnnouncement(m.common.limitApproaching(nextLength, maxLength));
    } else if (maxLength !== undefined && length >= maxLength && nextLength < maxLength) {
      setAnnouncement("");
    } else if (maxLength === undefined || nextLength <= maxLength * 0.9) {
      setAnnouncement("");
    }
    if (autoGrow) {
      const el = event.currentTarget;
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
    }
    onChange?.(event);
  };

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <label htmlFor={inputId} className="text-sm font-medium text-text-primary">
        {label}
      </label>
      <textarea
        ref={ref}
        id={inputId}
        value={value}
        defaultValue={defaultValue}
        maxLength={maxLength}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        onChange={handleChange}
        className={cn(
          cn("block w-full min-w-0 rounded-md border bg-surface px-3 py-2 text-sm text-text-primary", compact ? "min-h-16" : "min-h-control-textarea"),
          autoGrow ? "resize-none overflow-hidden" : "resize-y",
          "placeholder:text-text-muted",
          "transition-colors duration-fast ease-standard motion-reduce:transition-none",
          "focus-visible:border-focus-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring-halo",
          "disabled:cursor-not-allowed disabled:opacity-60",
          error ? "border-feedback-destructive" : "border-border-strong hover:border-border-hover",
          className,
        )}
        {...rest}
      />
      {hint || counterVisible ? (
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          {hint ? (
            <p id={hintId} className="text-sm text-text-secondary">
              {hint}
            </p>
          ) : (
            <span />
          )}
          {counterVisible ? (
            <>
              <span
                id={countId}
                aria-hidden="true"
                className={cn(
                  "font-mono text-xs tabular-nums text-text-muted",
                  maxLength !== undefined && length > maxLength * 0.9 && "text-feedback-warning",
                )}
              >
                {maxLength !== undefined ? `${length}/${maxLength}` : length}
              </span>
              <span id={countDescriptionId} className="sr-only">
                {maxLength !== undefined ? m.common.characterCount(length, maxLength) : length}
              </span>
              <span id={countAnnouncementId} className="sr-only" aria-live="polite" aria-atomic="true">
                {announcement}
              </span>
            </>
          ) : null}
        </div>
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
