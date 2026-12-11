import { Outlet } from "react-router";
import { PortalLocaleProvider, useMessages } from "../../lib/locale";
import { useSiteConfig } from "../../lib/useSiteConfig";
import { Alert } from "../../components/ui/Alert";
import { AppShell } from "../../components/shell/AppShell";

function PortalShellInner() {
  const m = useMessages();
  const { data: siteConfig } = useSiteConfig();

  const bannerText =
    siteConfig?.maintenance_banner.trim() ||
    (siteConfig && !siteConfig.submissions_enabled ? m.site.submissions_paused_notice : "");

  return (
    <AppShell localeSwitch>
      <div className="flex min-w-0 flex-col gap-8">
        {bannerText ? <Alert><span className="whitespace-pre-line">{bannerText}</span></Alert> : null}
        <Outlet />
      </div>
    </AppShell>
  );
}

export function PortalShell() {
  return (
    <PortalLocaleProvider>
      <PortalShellInner />
    </PortalLocaleProvider>
  );
}
