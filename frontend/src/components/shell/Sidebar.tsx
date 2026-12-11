import { useEffect, useState } from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { useQuery } from "@tanstack/react-query";
import { NavLink, useMatch, useNavigate } from "react-router";
import {
  BarChart3,
  FileSpreadsheet,
  FileText,
  Globe,
  House,
  List,
  LogOut,
  Mail,
  Palette,
  Users,
  UserRoundCog,
  X,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "../../features/auth/AuthProvider";
import { api } from "../../lib/api";
import { queryKeys } from "../../lib/queryKeys";
import { useMessages } from "../../lib/locale";
import type { AdminMessages } from "../../lib/messages.en";
import { cn } from "../../lib/cn";
import { BrandMark } from "../ui/BrandMark";
import { Button } from "../ui/Button";
import { IconButton } from "../ui/IconButton";

type NavItem = { to: string; label: string; icon: LucideIcon; end?: boolean; count?: number };
type NavGroup = { label: string; items: NavItem[] };

// Admin group order and labels exactly as in the mockup: Analytics first, then
// Applications and PDF, Form designer, Site and identity, Users and access,
// Emails and templates. System logs stays a route reachable from Settings (D1).
function adminItemsFor(m: AdminMessages, underReview: number): NavItem[] {
  return [
    { to: "/admin", label: m.admin.nav.dashboard, icon: BarChart3, end: true },
    { to: "/admin/submissions", label: m.admin.nav.submissions, icon: FileSpreadsheet, count: underReview },
    { to: "/admin/forms", label: m.admin.nav.form, icon: Palette },
    { to: "/admin/settings", label: m.admin.nav.settings, icon: Globe },
    { to: "/admin/users", label: m.admin.nav.users, icon: Users },
    { to: "/admin/emails", label: m.admin.nav.emails, icon: Mail },
  ];
}


// Portal group: overview, published forms catalogue, own submissions, profile.
function portalItemsFor(m: AdminMessages): NavItem[] {
  return [
  { to: "/", label: m.nav.overview, icon: House, end: true },
  { to: "/forms", label: m.nav.forms, icon: FileText },
  { to: "/submissions", label: m.nav.submissions, icon: List },
  { to: "/profile", label: m.nav.profile, icon: UserRoundCog },
];
}

function groupsFor(m: AdminMessages, role: string | undefined, underReview: number): NavGroup[] {
  const portalLabel = role === "admin" ? m.nav.section_policyholder : m.nav.section_workspace;
  const portal: NavGroup = { label: portalLabel, items: portalItemsFor(m) };
  if (role === "admin") {
    return [{ label: m.nav.section_admin, items: adminItemsFor(m, underReview) }, portal];
  }
  return [portal];
}

function initials(fullName: string, email: string): string {
  const source = fullName.trim() || email;
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return source.slice(0, 2).toUpperCase();
}

function NavEntry({ item, onNavigate }: { item: NavItem; onNavigate?: () => void }) {
  const Icon = item.icon;
  const onLegacyForm = useMatch("/admin/form") !== null;
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      className={({ isActive }) => {
        const active = isActive || (item.to === "/admin/forms" && onLegacyForm);
        return cn(
          "flex h-control items-center justify-between gap-2.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium transition-colors duration-fast ease-standard motion-reduce:transition-none sm:h-control-sm",
          "focus-visible:outline-(length:--width-focus-ring) focus-visible:outline-offset-2 focus-visible:outline-focus-ring",
          active
            ? "bg-surface-accent text-text-accent"
            : "text-text-secondary hover:bg-surface-subtle hover:text-text-primary",
        );
      }}
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <Icon aria-hidden="true" className="size-4 shrink-0" />
        <span className="truncate">{item.label}</span>
      </span>
      {item.count ? (
        <span className="font-mono text-[11px] tabular-nums opacity-80">{item.count}</span>
      ) : null}
    </NavLink>
  );
}

function SidebarBody({
  brandTo,
  onNavigate,
  onClose,
}: {
  brandTo: string;
  onNavigate?: () => void;
  onClose?: () => void;
}) {
  const m = useMessages();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  // Under-review count for the Applications item, as in the mockup. Shares the
  // overview query key so opening the admin area does not fetch the list twice.
  const recent = useQuery({
    queryKey: queryKeys.adminRecent,
    queryFn: () => api<{ status: string }[]>("/api/submissions?scope=all&limit=100&offset=0"),
    enabled: user?.role === "admin",
  });
  const underReview = recent.data?.filter((row) => row.status === "pending").length ?? 0;

  const onLogout = async () => {
    setBusy(true);
    try {
      await logout();
      navigate("/login", { replace: true });
    } finally {
      setBusy(false);
    }
  };

  const roleLabel = user?.role === "admin" ? m.common.role_admin : m.common.role_user;

  return (
    <>
      <div className="flex h-14 items-center justify-between gap-2 border-b border-border px-5">
        <BrandMark to={brandTo} size="sm" onClick={onNavigate} />
        {onClose ? (
          <IconButton label={m.common.close} icon={<X aria-hidden="true" className="size-4" />} onClick={onClose} />
        ) : null}
      </div>
      <nav aria-label={m.nav.sidebar_label} className="flex flex-1 flex-col gap-6 overflow-y-auto px-3 py-4">
        {groupsFor(m, user?.role, underReview).map((group) => (
          <div key={group.label} className="flex flex-col gap-0.5">
            <p className="px-2.5 pb-1.5 text-[11px] font-semibold text-text-secondary">{group.label}</p>
            {group.items.map((item) => (
              <NavEntry key={item.to} item={item} onNavigate={onNavigate} />
            ))}
          </div>
        ))}
      </nav>
      <div className="flex flex-col gap-2 border-t border-border p-3">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-surface-subtle text-xs font-mono font-semibold text-text-primary"
          >
            {initials(user?.full_name ?? "", user?.email ?? "")}
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-text-primary">{user?.full_name || user?.email}</p>
            <p className="truncate text-xs text-text-muted">
              {user?.full_name ? `${roleLabel} · ${user?.email}` : roleLabel}
            </p>
          </div>
        </div>
        <Button
          variant="ghost"
          size="sm"
          align="start"
          className="w-full"
          onClick={onLogout}
          loading={busy}
        >
          <LogOut aria-hidden="true" className="size-3.5" />
          {m.common.sign_out}
        </Button>
      </div>
    </>
  );
}

// Desktop sidebar (hidden below lg) plus the mobile drawer. The drawer is built on the Radix
// Dialog root from the P2 Dialog primitive: focus is trapped, Escape closes, and the overlay
// is the shared --surface-scrim. Drawer metrics come from tokens (16.5rem, max 82vw).
export function Sidebar({
  open,
  onOpenChange,
  brandTo = "/",
  desktopHidden = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  brandTo?: string;
  desktopHidden?: boolean;
}) {
  // The drawer only exists below lg; if the viewport grows past the breakpoint while it is
  // open, close it so it does not linger over the desktop layout.
  const m = useMessages();
  useEffect(() => {
    // 64rem mirrors Tailwind's lg breakpoint (the drawer is hidden from lg: up).
    const mq = window.matchMedia("(min-width: 64rem)");
    const close = () => {
      if (mq.matches) onOpenChange(false);
    };
    mq.addEventListener("change", close);
    return () => mq.removeEventListener("change", close);
  }, [onOpenChange]);

  return (
    <>
      <aside className={cn("sticky top-0 hidden h-dvh w-(--shell-sidebar-width) shrink-0 flex-col border-r border-border bg-surface", !desktopHidden && "lg:flex")}>
        <SidebarBody brandTo={brandTo} />
      </aside>
      <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-surface-scrim" />
          <DialogPrimitive.Content
            aria-describedby={undefined}
            onCloseAutoFocus={(event) => {
              // No Dialog.Trigger exists (the menu button lives in TopBar), so Radix has no
              // trigger to restore focus to. Send it back to the menu button; if the drawer
              // closed because the viewport crossed lg, the button is hidden, so fall back
              // to the main landmark instead of dropping focus to body.
              event.preventDefault();
              const menuButton = document.getElementById("shell-menu-button");
              if (menuButton && menuButton.offsetParent !== null) {
                menuButton.focus();
              } else {
                document.querySelector("main")?.focus();
              }
            }}
            className="fixed inset-y-0 left-0 z-50 flex h-full w-(--shell-drawer-width) max-w-(--shell-drawer-max-w) flex-col border-r border-border bg-surface focus:outline-none"
          >
            <DialogPrimitive.Title className="sr-only">{m.appName}</DialogPrimitive.Title>
            <SidebarBody brandTo={brandTo} onNavigate={() => onOpenChange(false)} onClose={() => onOpenChange(false)} />
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </>
  );
}
