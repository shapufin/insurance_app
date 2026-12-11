import { Select as SelectPrimitive } from "radix-ui";
import { useId, useMemo, useState } from "react";
import { ChevronDown, Check, Search, X } from "lucide-react";
import { cn } from "../../lib/cn";
import { useMessages } from "../../lib/locale";

export type SelectOption = { value: string; label: string };

type Props = {
  label: string;
  value: string | undefined;
  options: SelectOption[];
  placeholder: string;
  onChange: (value: string) => void;
  error?: string;
  disabled?: boolean;
  required?: boolean;
  ariaDescribedBy?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  clearable?: boolean;
  clearLabel?: string;
  labelSrOnly?: boolean;
  labelClassName?: string;
  triggerClassName?: string;
};

// Radix Select: the required replacement for a native select (CLAUDE.md rule 6, HANDOVER 11.4).
export function SelectField({
  label,
  value,
  options,
  placeholder,
  onChange,
  error,
  disabled,
  required,
  ariaDescribedBy,
  searchable = false,
  searchPlaceholder: searchPlaceholderProp,
  clearable = false,
  clearLabel: clearLabelProp,
  labelSrOnly = false,
  labelClassName,
  triggerClassName,
}: Props) {
  const m = useMessages();
  const searchPlaceholder = searchPlaceholderProp ?? m.common.search_placeholder;
  const clearLabel = clearLabelProp ?? m.common.clear_selection;
  const generated = useId();
  const triggerId = `${generated}-trigger`;
  const errorId = `${generated}-error`;
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!searchable || !q) return options;
    return options.filter(
      (opt) => opt.label.toLowerCase().includes(q) || opt.value.toLowerCase().includes(q),
    );
  }, [options, query, searchable]);

  const describedBy = [ariaDescribedBy, error ? errorId : undefined].filter(Boolean).join(" ") || undefined;

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2">
        <span id={`${generated}-label`} className={cn("text-sm font-medium text-text-primary", labelSrOnly && "sr-only", labelClassName)}>
          {label}
        </span>
        {clearable && value && !disabled ? (
          <button
            type="button"
            onClick={() => onChange("")}
            className="inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-xs text-text-secondary hover:bg-surface-subtle hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
          >
            <X aria-hidden="true" className="size-3" />
            <span>{clearLabel}</span>
          </button>
        ) : null}
      </div>
      <SelectPrimitive.Root
        value={value ?? ""}
        onValueChange={onChange}
        onOpenChange={(open) => {
          if (!open) setQuery("");
        }}
        disabled={disabled}
      >
        <SelectPrimitive.Trigger
          id={triggerId}
          aria-labelledby={`${generated}-label ${triggerId}`}
          aria-invalid={error ? true : undefined}
          aria-required={required ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            "flex h-control w-full min-w-0 items-center justify-between gap-2 rounded-lg border bg-surface px-3 py-1.5 text-start text-xs text-text-primary sm:h-control-md",
            "transition-colors duration-fast ease-standard motion-reduce:transition-none",
            "focus-visible:border-focus-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring-halo",
            "disabled:cursor-not-allowed disabled:opacity-50",
            error ? "border-feedback-error" : "border-border-strong hover:border-border-hover",
            triggerClassName,
          )}
        >
          <SelectPrimitive.Value placeholder={placeholder} />
          <SelectPrimitive.Icon asChild>
            <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-text-secondary" />
          </SelectPrimitive.Icon>
        </SelectPrimitive.Trigger>
        <SelectPrimitive.Portal>
          <SelectPrimitive.Content
            position="popper"
            sideOffset={4}
            className="z-50 max-h-72 min-w-(--radix-select-trigger-width) overflow-hidden rounded-lg border border-border bg-surface shadow-lg"
          >
            {searchable ? (
              <div className="border-b border-border p-1.5">
                <div className="relative">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-text-muted"
                  />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => e.stopPropagation()}
                    placeholder={searchPlaceholder}
                    aria-label={searchPlaceholder}
                    className="h-8 w-full rounded-sm border border-border bg-surface-subtle pe-2 ps-8 text-sm text-text-primary placeholder:text-text-muted focus-visible:border-focus-ring focus-visible:outline-none"
                  />
                </div>
              </div>
            ) : null}
            <SelectPrimitive.Viewport className="p-1">
              {filtered.map((option) => (
                <SelectPrimitive.Item
                  key={option.value}
                  value={option.value}
                  className="relative flex cursor-default items-center rounded-sm py-1.5 pe-3 ps-8 text-sm text-text-primary outline-none data-highlighted:bg-surface-subtle data-disabled:opacity-50"
                >
                  <SelectPrimitive.ItemIndicator className="absolute start-2 inline-flex">
                    <Check aria-hidden="true" className="size-4 text-action-primary" />
                  </SelectPrimitive.ItemIndicator>
                  <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
                </SelectPrimitive.Item>
              ))}
            </SelectPrimitive.Viewport>
          </SelectPrimitive.Content>
        </SelectPrimitive.Portal>
      </SelectPrimitive.Root>
      {error ? (
        <p id={errorId} className="text-sm text-feedback-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
