import { ShieldCheck } from "lucide-react";
import { Link } from "react-router";
import { useMessages } from "../../lib/locale";
import { useSiteConfig } from "../../lib/useSiteConfig";

// Brand lockup used in both shells and the auth screens. The icon is decorative; the name carries meaning.
// size="sm" is the shell/auth lockup: h-6 badge, ShieldCheck h-3.5, text-sm semibold (01-design-system 3.1).
export function BrandMark({
  to = "/",
  size = "md",
  onClick,
}: {
  to?: string;
  size?: "md" | "sm";
  onClick?: () => void;
}) {
  const m = useMessages();
  const { data: site } = useSiteConfig();
  const brand = site?.site_name || m.appName;
  if (size === "sm") {
    return (
      <Link
        to={to}
        onClick={onClick}
        className="inline-flex min-h-control items-center gap-2.5 rounded-md focus-visible:outline-(length:--width-focus-ring) focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
      >
        <span className="flex size-6 items-center justify-center rounded-sm bg-action-primary text-action-primary-text">
          <ShieldCheck aria-hidden="true" className="size-3.5" />
        </span>
        <span className="text-sm font-semibold tracking-tight text-text-primary">{brand}</span>
      </Link>
    );
  }
  return (
    <Link to={to} onClick={onClick} className="inline-flex min-h-control items-center gap-3 rounded-md focus-visible:outline-(length:--width-focus-ring) focus-visible:outline-offset-2 focus-visible:outline-focus-ring">
      <span className="flex size-9 items-center justify-center rounded-md bg-action-primary text-action-primary-text">
        <ShieldCheck aria-hidden="true" className="size-5" />
      </span>
      <span className="font-display text-lg font-semibold text-text-primary">{brand}</span>
    </Link>
  );
}
