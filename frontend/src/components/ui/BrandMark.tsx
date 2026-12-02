import { ShieldCheck } from "lucide-react";
import { Link } from "react-router";
import { sq } from "../../lib/messages";

// Brand lockup used in both shells and the auth screens. The icon is decorative; the name carries meaning.
export function BrandMark({ to = "/" }: { to?: string }) {
  return (
    <Link to={to} className="inline-flex min-h-control items-center gap-3 rounded-md focus-visible:outline-(length:--width-focus-ring) focus-visible:outline-offset-2 focus-visible:outline-focus-ring">
      <span className="flex size-9 items-center justify-center rounded-md bg-action-primary text-action-primary-text">
        <ShieldCheck aria-hidden="true" className="size-5" />
      </span>
      <span className="font-display text-lg font-semibold text-text-primary">{sq.appName}</span>
    </Link>
  );
}
