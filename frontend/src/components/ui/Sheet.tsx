import type { ComponentPropsWithoutRef } from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { X } from "lucide-react";
import { IconButton } from "./IconButton";

type Props = Pick<
  ComponentPropsWithoutRef<typeof DialogPrimitive.Content>,
  "children" | "onOpenAutoFocus" | "onCloseAutoFocus"
> & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  closeLabel: string;
};

// Side panel on the Dialog primitive: focus trap, Escape and scroll lock included. Full width on a
// phone, a right-hand panel from sm up.
export function Sheet({ open, onOpenChange, title, closeLabel, children, ...focus }: Props) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-surface-scrim" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed inset-y-0 end-0 z-50 flex w-full flex-col border-s border-border bg-surface-page text-text-primary shadow-pop focus:outline-none sm:max-w-md"
          {...focus}
        >
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-surface px-4 py-3">
            <DialogPrimitive.Title className="font-display text-lg font-semibold text-text-primary">
              {title}
            </DialogPrimitive.Title>
            <DialogPrimitive.Close asChild>
              <IconButton label={closeLabel} icon={<X aria-hidden="true" className="size-4" />} />
            </DialogPrimitive.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
