import { useQuery } from "@tanstack/react-query";
import type { components } from "../types/api";
import { api } from "./api";
import { queryKeys } from "./queryKeys";

export type SiteConfigOut = components["schemas"]["SiteConfigOut"];

export function useSiteConfig() {
  return useQuery({
    queryKey: queryKeys.siteConfig,
    queryFn: () => api<SiteConfigOut>("/api/site-config"),
    staleTime: 60_000,
    retry: false,
  });
}
