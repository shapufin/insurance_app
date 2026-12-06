import { Outlet } from "react-router";
import { sq } from "../../lib/messages";
import { useSiteConfig } from "../../lib/useSiteConfig";
import { Alert } from "../../components/ui/Alert";
import { AppShell } from "../../components/shell/AppShell";

export function PortalShell() {
  const { data: siteConfig } = useSiteConfig();

  const bannerText =
    siteConfig?.maintenance_banner.trim() ||
    (siteConfig && !siteConfig.submissions_enabled ? sq.site.submissions_paused_notice : "");

  return (
    <AppShell>
      <div className="flex min-w-0 flex-col gap-8">
        {bannerText ? <Alert><span className="whitespace-pre-line">{bannerText}</span></Alert> : null}
        <Outlet />
      </div>
    </AppShell>
  );
}
