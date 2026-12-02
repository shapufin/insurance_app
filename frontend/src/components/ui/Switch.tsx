import { Switch as SwitchPrimitive } from "radix-ui";
import { cn } from "../../lib/cn";

type Props = {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
  id?: string;
  "aria-labelledby"?: string;
  "aria-label"?: string;
};

// role="switch" via Radix. Track --control-track / --action-primary, thumb --surface, duration-fast.
export function Switch({ checked, onCheckedChange, disabled, className, ...rest }: Props) {
  return (
    <SwitchPrimitive.Root
      checked={checked}
      onCheckedChange={onCheckedChange}
      disabled={disabled}
      className={cn(
        "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-transparent px-0.5",
        "transition-colors duration-fast ease-standard motion-reduce:transition-none",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface-page",
        "disabled:cursor-not-allowed disabled:opacity-50",
        "data-[state=checked]:bg-action-primary data-[state=unchecked]:bg-control-track",
        className,
      )}
      {...rest}
    >
      <SwitchPrimitive.Thumb
        className={cn(
          "block size-4 rounded-full bg-surface",
          "transition-transform duration-fast ease-standard motion-reduce:transition-none",
          "data-[state=checked]:translate-x-4 data-[state=unchecked]:translate-x-0",
        )}
      />
    </SwitchPrimitive.Root>
  );
}
