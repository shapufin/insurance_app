import { useQuery } from "@tanstack/react-query";
import type { components } from "../types/api";
import { api } from "./api";
import { setDisplayCurrency } from "./format";
import { queryKeys } from "./queryKeys";

export type SiteConfigOut = components["schemas"]["SiteConfigOut"];

export function useSiteConfig() {
  return useQuery({
    queryKey: queryKeys.siteConfig,
    queryFn: async () => {
      const config = await api<SiteConfigOut>("/api/site-config");
      setDisplayCurrency(config.currency_code);
      return config;
    },
    staleTime: 60_000,
    retry: false,
  });
}
