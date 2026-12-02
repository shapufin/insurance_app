import { forwardRef, type ComponentPropsWithoutRef } from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { cn } from "../../lib/cn";

// Modal variant only, self-portaling: <Dialog.Content> renders overlay + box.
// The drawer variant is Stage B and intentionally not built.
export const Dialog = {
  Root: DialogPrimitive.Root,
  Trigger: DialogPrimitive.Trigger,
  Close: DialogPrimitive.Close,
  Content: forwardRef<HTMLDivElement, ComponentPropsWithoutRef<typeof DialogPrimitive.Content>>(
    function Content({ className, children, ...rest }, ref) {
      return (
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-surface-scrim" />
          <DialogPrimitive.Content
            ref={ref}
            className={cn(
              "fixed inset-x-4 top-1/2 z-50 mx-auto flex max-h-[var(--dialog-max-h)] max-w-lg -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-lg border border-border bg-surface p-6 text-text-primary shadow-pop",
              "focus:outline-none",
              className,
            )}
            {...rest}
          >
            {children}
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      );
    },
  ),
  Title: forwardRef<HTMLHeadingElement, ComponentPropsWithoutRef<typeof DialogPrimitive.Title>>(
    function Title({ className, ...rest }, ref) {
      return (
        <DialogPrimitive.Title
          ref={ref}
          className={cn("font-display text-lg font-semibold text-text-primary", className)}
          {...rest}
        />
      );
    },
  ),
  Description: forwardRef<HTMLParagraphElement, ComponentPropsWithoutRef<typeof DialogPrimitive.Description>>(
    function Description({ className, ...rest }, ref) {
      return (
        <DialogPrimitive.Description
          ref={ref}
          className={cn("text-sm text-text-secondary", className)}
          {...rest}
        />
      );
    },
  ),
};
