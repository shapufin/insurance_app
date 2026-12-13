import { useEffect, useId, useState } from "react";
import { Check, ChevronDown, LoaderCircle } from "lucide-react";
import { cn } from "../../lib/cn";

export type ComboboxOption = {
  value: string;
  label: string;
  meta?: string;
};

type Props = {
  label: string;
  labelSrOnly?: boolean;
  value: string;
  selectedLabel: string;
  options: ComboboxOption[];
  onSearchChange: (query: string) => void;
  onSelect: (value: string) => void;
  placeholder: string;
  searchPlaceholder: string;
  emptyText: string;
  loading?: boolean;
  footerText?: string;
  disabled?: boolean;
  className?: string;
};

// WAI-ARIA combobox: the input keeps focus, owns aria-activedescendant and the
// listbox is a popup of non-focusable options. Search text is controlled here and
// sent to the caller, which decides whether options come from a server query.
export function Combobox({
  label,
  labelSrOnly = false,
  value,
  selectedLabel,
  options,
  onSearchChange,
  onSelect,
  placeholder,
  searchPlaceholder,
  emptyText,
  loading = false,
  footerText,
  disabled = false,
  className,
}: Props) {
  const generated = useId();
  const labelId = `${generated}-label`;
  const listId = `${generated}-listbox`;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  useEffect(() => {
    setActive(0);
  }, [options]);

  useEffect(() => {
    if (!open || options.length === 0) return;
    document
      .getElementById(`${listId}-option-${active}`)
      ?.scrollIntoView({ block: "nearest" });
  }, [active, listId, open, options.length]);

  const openList = () => {
    if (disabled) return;
    setOpen(true);
    setQuery("");
    onSearchChange("");
  };

  const closeList = () => {
    setOpen(false);
    setQuery("");
  };

  const choose = (index: number) => {
    const option = options[index];
    if (!option) return;
    onSelect(option.value);
    closeList();
  };

  const activeId =
    open && options.length > 0 ? `${listId}-option-${Math.min(active, options.length - 1)}` : undefined;

  return (
    <div className={cn("relative flex flex-col gap-1", className)}>
      <span
        id={labelId}
        className={cn("text-sm font-medium text-text-primary", labelSrOnly && "sr-only")}
      >
        {label}
      </span>
      <div className="relative">
        <input
          role="combobox"
          type="text"
          autoComplete="off"
          spellCheck={false}
          aria-labelledby={labelId}
          aria-expanded={open}
          aria-controls={listId}
          aria-activedescendant={activeId}
          aria-autocomplete="list"
          disabled={disabled}
          value={open ? query : selectedLabel}
          placeholder={open ? searchPlaceholder : placeholder}
          onFocus={openList}
          onClick={() => {
            if (!open) openList();
          }}
          onChange={(event) => {
            setQuery(event.target.value);
            onSearchChange(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              if (!open) openList();
              else setActive((index) => Math.min(index + 1, options.length - 1));
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setActive((index) => Math.max(index - 1, 0));
            } else if (event.key === "Home" && open) {
              event.preventDefault();
              setActive(0);
            } else if (event.key === "End" && open) {
              event.preventDefault();
              setActive(Math.max(options.length - 1, 0));
            } else if (event.key === "Enter") {
              event.preventDefault();
              if (open) choose(active);
              else openList();
            } else if (event.key === "Escape") {
              if (open) {
                event.preventDefault();
                closeList();
              }
            } else if (event.key === "Tab") {
              closeList();
            }
          }}
          onBlur={(event) => {
            if (!event.currentTarget.parentElement?.parentElement?.contains(event.relatedTarget)) {
              closeList();
            }
          }}
          className={cn(
            "h-control w-full min-w-0 rounded-lg border border-border-strong bg-surface px-3 pe-9 text-xs text-text-primary sm:h-control-md",
            "transition-colors duration-fast ease-standard motion-reduce:transition-none",
            "placeholder:text-text-muted hover:border-border-hover",
            "focus-visible:border-focus-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring-halo",
            "disabled:cursor-not-allowed disabled:opacity-50",
          )}
        />
        <span className="pointer-events-none absolute inset-y-0 end-3 flex items-center">
          {loading ? (
            <LoaderCircle aria-hidden="true" className="size-4 animate-spin text-text-secondary motion-reduce:animate-none" />
          ) : (
            <ChevronDown aria-hidden="true" className="size-4 text-text-secondary" />
          )}
        </span>
      </div>
      {open ? (
        <div
          id={listId}
          role="listbox"
          aria-labelledby={labelId}
          className="absolute inset-x-0 top-full z-50 mt-1 max-h-80 overflow-y-auto rounded-lg border border-border bg-surface p-1 shadow-lg"
        >
          {options.length === 0 ? (
            <p role="status" className="px-2 py-3 text-sm text-text-secondary">
              {loading ? searchPlaceholder : emptyText}
            </p>
          ) : (
            options.map((option, index) => {
              const selected = option.value === value;
              return (
                <div
                  key={option.value}
                  id={`${listId}-option-${index}`}
                  role="option"
                  aria-selected={selected}
                  onMouseDown={(event) => {
                    // Keep focus in the input so the popup does not close before the click lands.
                    event.preventDefault();
                    choose(index);
                  }}
                  onMouseEnter={() => setActive(index)}
                  className={cn(
                    "flex min-h-8 cursor-pointer select-none items-center gap-2 rounded-sm px-2 py-1.5 text-sm text-text-primary",
                    index === active && "bg-surface-subtle",
                  )}
                >
                  <span className="inline-flex size-4 shrink-0 items-center justify-center">
                    {selected ? <Check aria-hidden="true" className="size-4 text-action-primary" /> : null}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{option.label}</span>
                  {option.meta ? (
                    <span className="shrink-0 font-mono text-xs tabular-nums text-text-muted">{option.meta}</span>
                  ) : null}
                </div>
              );
            })
          )}
          {footerText ? (
            <p className="mt-1 border-t border-border px-2 py-1.5 text-xs text-text-secondary">{footerText}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
