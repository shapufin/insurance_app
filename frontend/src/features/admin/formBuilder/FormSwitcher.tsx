import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import type { components } from "../../../types/api";
import { api } from "../../../lib/api";
import { useMessages } from "../../../lib/locale";
import { queryKeys } from "../../../lib/queryKeys";
import { useDebounced } from "../../../lib/useDebounced";
import { Combobox, type ComboboxOption } from "../../../components/ui/Combobox";

type AdminFormPageOut = components["schemas"]["AdminFormPageOut"];
type AdminFormSummaryOut = components["schemas"]["AdminFormSummaryOut"];

const OPTION_LIMIT = 20;

export function formOptionsUrl(search: string): string {
  const params = new URLSearchParams({
    limit: String(OPTION_LIMIT),
    offset: "0",
    status: "all",
  });
  const term = search.trim();
  if (term) params.set("search", term);
  return `/api/admin/forms?${params.toString()}`;
}

// The current form stays selectable even when it is outside the current page of results.
export function withCurrentOption(
  options: ComboboxOption[],
  current: ComboboxOption,
): ComboboxOption[] {
  if (options.some((option) => option.value === current.value)) return options;
  return [current, ...options];
}

export function FormSwitcher({
  currentKey,
  currentTitle,
  disabled = false,
}: {
  currentKey: string;
  currentTitle: string;
  disabled?: boolean;
}) {
  const m = useMessages();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounced(search, 200);
  const formsQuery = useQuery({
    queryKey: queryKeys.adminFormOptions(debouncedSearch),
    queryFn: () => api<AdminFormPageOut>(formOptionsUrl(debouncedSearch)),
    placeholderData: (previous) => previous,
    staleTime: 60_000,
  });

  const f = m.admin.form;
  const current: ComboboxOption = { value: currentKey, label: currentTitle };
  const loaded: ComboboxOption[] = (formsQuery.data?.items ?? []).map(
    (item: AdminFormSummaryOut) => ({
      value: item.key,
      label: item.title,
      meta: f.state[item.status],
    }),
  );
  const options =
    debouncedSearch.trim() === "" ? withCurrentOption(loaded, current) : loaded;
  const total = formsQuery.data?.total_count ?? 0;
  const hasMore = formsQuery.data?.has_more ?? false;

  return (
    <Combobox
      label={f.switchForm}
      labelSrOnly
      className="w-full min-w-0 sm:w-64"
      value={currentKey}
      selectedLabel={currentTitle}
      options={options}
      onSearchChange={setSearch}
      onSelect={(next) => {
        setSearch("");
        if (next !== currentKey) navigate(`/admin/forms/${encodeURIComponent(next)}`);
      }}
      placeholder={f.switchForm}
      searchPlaceholder={f.switcherSearch}
      emptyText={f.switcherEmpty}
      loading={formsQuery.isFetching}
      footerText={hasMore ? f.switcherMore(options.length, total) : undefined}
      disabled={disabled}
    />
  );
}
