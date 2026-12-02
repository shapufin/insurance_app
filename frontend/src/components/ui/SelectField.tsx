import { Select as SelectPrimitive } from "radix-ui";
import { useId } from "react";
import { ChevronDown, Check } from "lucide-react";
import { cn } from "../../lib/cn";

export type SelectOption = { value: string; label: string };

type Props = {
  label: string;
  value: string | undefined;
  options: SelectOption[];
  placeholder: string;
  onChange: (value: string) => void;
  error?: string;
  disabled?: boolean;
};

// Radix Select: the required replacement for a native select (CLAUDE.md rule 6, HANDOVER 11.4).
export function SelectField({ label, value, options, placeholder, onChange, error, disabled }: Props) {
  const generated = useId();
  const triggerId = `${generated}-trigger`;
  return (
    <div className="flex flex-col gap-1">
      <span id={`${generated}-label`} className="text-sm font-medium text-text-primary">
        {label}
      </span>
      <SelectPrimitive.Root value={value ?? ""} onValueChange={onChange} disabled={disabled}>
        <SelectPrimitive.Trigger
          id={triggerId}
          aria-labelledby={`${generated}-label ${triggerId}`}
          aria-invalid={error ? true : undefined}
          className={cn(
            "flex h-11 w-full min-w-0 items-center justify-between gap-2 rounded-md border bg-surface px-3 text-start text-base text-text-primary",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring",
            "disabled:cursor-not-allowed disabled:opacity-50",
            error ? "border-feedback-error" : "border-border-strong hover:border-text-secondary",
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
            className="z-50 max-h-72 min-w-(--radix-select-trigger-width) overflow-hidden rounded-md border border-border-strong bg-surface"
          >
            <SelectPrimitive.Viewport className="p-1">
              {options.map((option) => (
                <SelectPrimitive.Item
                  key={option.value}
                  value={option.value}
                  className="relative flex min-h-11 cursor-default items-center rounded-sm ps-8 pe-3 text-base text-text-primary outline-none data-highlighted:bg-surface-subtle data-disabled:opacity-50"
                >
                  <SelectPrimitive.ItemIndicator className="absolute start-2 inline-flex">
                    <Check aria-hidden="true" className="size-4" />
                  </SelectPrimitive.ItemIndicator>
                  <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
                </SelectPrimitive.Item>
              ))}
            </SelectPrimitive.Viewport>
          </SelectPrimitive.Content>
        </SelectPrimitive.Portal>
      </SelectPrimitive.Root>
      {error ? (
        <p className="text-sm text-feedback-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
