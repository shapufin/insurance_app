import { Tabs as TabsPrimitive } from "radix-ui";
import { forwardRef, type ComponentPropsWithoutRef, type ReactNode } from "react";
import { cn } from "../../lib/cn";

export const Tabs = TabsPrimitive.Root;

export function TabsList({ className, ...rest }: ComponentPropsWithoutRef<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List
      className={cn("flex max-w-full items-center gap-1 overflow-x-auto rounded-lg bg-surface-subtle p-1", className)}
      {...rest}
    />
  );
}

// Shared trigger recipe. Also exported for link-based segments (auth, P3): apply it to an <a>
// and add the active treatment via aria-current or your own state class.
export const tabsTriggerClass = cn(
  "inline-flex items-center justify-center whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium text-text-secondary",
  "transition-all duration-fast ease-standard hover:text-text-primary motion-reduce:transition-none",
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
  "disabled:cursor-not-allowed disabled:opacity-50",
  "data-[state=active]:bg-surface data-[state=active]:text-text-primary data-[state=active]:shadow-tab-active",
  "aria-[current=page]:bg-surface aria-[current=page]:text-text-primary aria-[current=page]:shadow-tab-active",
  "aria-pressed:bg-surface aria-pressed:text-text-primary aria-pressed:shadow-tab-active",
);

export type SegmentedOption = { value: string; label: ReactNode };

export function SegmentedControl({
  label,
  value,
  options,
  onValueChange,
}: {
  label: string;
  value: string;
  options: SegmentedOption[];
  onValueChange: (value: string) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex max-w-full items-center gap-1 overflow-x-auto rounded-lg bg-surface-subtle p-1">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onValueChange(option.value)}
          className={cn(tabsTriggerClass, "py-1.5 transition-colors")}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export const TabsTrigger = forwardRef<
  HTMLButtonElement,
  ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>
>(function TabsTrigger({ className, ...rest }, ref) {
  return <TabsPrimitive.Trigger ref={ref} className={cn(tabsTriggerClass, className)} {...rest} />;
});

export function TabsContent({ className, ...rest }: ComponentPropsWithoutRef<typeof TabsPrimitive.Content>) {
  return <TabsPrimitive.Content className={cn("mt-5", className)} {...rest} />;
}
