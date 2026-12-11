import { forwardRef, type ComponentPropsWithoutRef } from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { cn } from "../../lib/cn";

type DialogContentProps = ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
  size?: "default" | "panel" | "wide";
  // Center floats a modal; right pins a full-height drawer to the right edge.
  // Kept as a variant because cn() only joins classes, so a className override
  // cannot reliably beat the base positioning utilities.
  position?: "center" | "right";
};

// Modal variant only, self-portaling: <Dialog.Content> renders overlay + box.
// The drawer variant is Stage B and intentionally not built.
export const Dialog = {
  Root: DialogPrimitive.Root,
  Trigger: DialogPrimitive.Trigger,
  Close: DialogPrimitive.Close,
  Content: forwardRef<HTMLDivElement, DialogContentProps>(
    function Content({ className, children, size = "default", position = "center", ...rest }, ref) {
      return (
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-surface-scrim" />
          <DialogPrimitive.Content
            ref={ref}
            className={cn(
              "fixed z-50 flex flex-col border border-border bg-surface text-text-primary shadow-pop focus:outline-none",
              position === "center" &&
                "inset-x-4 top-1/2 mx-auto max-h-[var(--dialog-max-h)] -translate-y-1/2 overflow-y-auto rounded-xl",
              position === "right" &&
                "inset-y-0 left-4 right-4 h-dvh w-auto max-h-none translate-y-0 sm:left-auto sm:right-0 sm:w-full sm:rounded-none sm:border-y-0 sm:border-r-0",
              size === "default" && "max-w-lg gap-4 p-6",
              size === "panel" && "max-w-2xl gap-0 overflow-hidden p-0",
              size === "wide" &&
                "max-w-[var(--dialog-wide)] gap-0 overflow-hidden p-0",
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
