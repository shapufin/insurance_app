import { useRef, type ReactElement } from "react";
import { DropdownMenu } from "radix-ui";
import type { LucideIcon } from "lucide-react";
import { cn } from "../../lib/cn";

export type MenuItem = {
  label: string;
  icon: LucideIcon;
  onSelect: () => void;
  disabled?: boolean;
  destructive?: boolean;
};

// Action menu over Radix DropdownMenu: arrow keys, Home/End, typeahead, Escape and focus return
// come from the primitive. A chosen action runs after focus is back on the trigger, so an action
// that moves focus (delete, open the JSON editor) is not undone by the menu closing.
export function Menu({ trigger, items }: { trigger: ReactElement; items: MenuItem[] }) {
  const pending = useRef<(() => void) | null>(null);

  // Not modal: the modal menu sets aria-hidden over a page that still holds focusable controls.
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={4}
          collisionPadding={8}
          onCloseAutoFocus={() => {
            const run = pending.current;
            pending.current = null;
            if (run) setTimeout(run, 0);
          }}
          className="z-50 min-w-48 rounded-md border border-border bg-surface p-1 shadow-(--elev-pop)"
        >
          {items.map(({ label, icon: Icon, onSelect, disabled, destructive }) => (
            <DropdownMenu.Item
              key={label}
              disabled={disabled}
              onSelect={() => {
                pending.current = onSelect;
              }}
              className={cn(
                "flex min-h-9 cursor-pointer select-none items-center gap-2 rounded-sm px-3 py-2 text-sm font-medium outline-none",
                "data-highlighted:bg-surface-subtle data-highlighted:outline-2 data-highlighted:outline-focus-ring active:bg-border",
                "data-disabled:cursor-not-allowed data-disabled:opacity-50",
                destructive ? "text-feedback-error" : "text-text-primary",
              )}
            >
              <Icon aria-hidden="true" className="size-4 shrink-0" />
              {label}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
