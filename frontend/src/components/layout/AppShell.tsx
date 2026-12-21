"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/components/providers/AuthProvider";
import { apiRequest } from "@/lib/api";
import type { ApiEnvelope, OrganizationSummary } from "@/types/auth";
import Brand from "@/components/ui/Brand";
import styles from "./AppShell.module.scss";

const nav = [
  { label: "Overview", href: "/", icon: "◫" },
  { label: "Inventory", href: "/inventory", icon: "▦", key: "inventory" },
  { label: "Point of Sale", href: "/pos", icon: "▣", key: "pos" },
  { label: "Finance", href: "/finance", icon: "◈", key: "finance" },
  { label: "Customers", href: "/crm", icon: "♧", key: "crm" },
  { label: "Procurement", href: "/procurement", icon: "⇄", key: "procurement" },
  { label: "People & HR", href: "/hr", icon: "♙", key: "hr" },
];

type AppShellProps = {
  children: React.ReactNode;
  organizationName: string;
  enabledModules?: string[];
};

export default function AppShell({ children, organizationName, enabledModules = [] }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, logout } = useAuth();
  const [organizations, setOrganizations] = useState<OrganizationSummary[]>([]);
  const [selectedOrganizationId, setSelectedOrganizationId] = useState("");
  const [switching, setSwitching] = useState(false);
  const [switchError, setSwitchError] = useState("");

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    let active = true;
    apiRequest<ApiEnvelope<{ organizations: OrganizationSummary[] }>>("/api/organizations")
      .then((result) => {
        if (!active) return;
        setOrganizations(result.data.organizations || []);
        const savedId = window.localStorage.getItem("saane.organizationId") || "";
        setSelectedOrganizationId(savedId);
      })
      .catch((error) => {
        if (active) setSwitchError(error instanceof Error ? error.message : "Unable to load organizations.");
      });
    return () => { active = false; };
  }, [loading, user, router]);

  const activeOrganizationId = useMemo(() => {
    if (selectedOrganizationId && organizations.some((item) => item.id === selectedOrganizationId)) return selectedOrganizationId;
    return "";
  }, [organizations, selectedOrganizationId]);

  async function switchOrganization(organizationId: string) {
    if (!organizationId || organizationId === activeOrganizationId) return;
    setSwitching(true);
    setSwitchError("");
    try {
      await apiRequest(`/api/organizations/${organizationId}/switch`, { method: "POST" });
      window.localStorage.setItem("saane.organizationId", organizationId);
      setSelectedOrganizationId(organizationId);
      window.location.assign(pathname || "/");
    } catch (error) {
      setSwitchError(error instanceof Error ? error.message : "Unable to switch organization.");
      setSwitching(false);
    }
  }

  const pageTitle = pathname === "/"
    ? "Overview"
    : pathname === "/branches"
      ? "Branch management"
      : pathname === "/users"
        ? "Users & roles"
        : nav.find((item) => item.href === pathname)?.label || pathname.split("/").filter(Boolean).join(" / ").replaceAll("-", " ");

  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar}>
        <Link href="/" className={styles.brandLink}><Brand /></Link>
        <div className={styles.org}>
          <span className={styles.orgAvatar}>{organizationName.slice(0, 1).toUpperCase()}</span>
          <span className={styles.orgDetails}>
            <b>{organizationName}</b>
            <small>Organization workspace</small>
          </span>
          <span className={styles.chevron}>⌄</span>
        </div>
        {organizations.length > 1 && (
          <label className={styles.organizationPicker}>
            <span>Switch organization</span>
            <select value={activeOrganizationId} disabled={switching} onChange={(event) => void switchOrganization(event.target.value)}>
              <option value="" disabled>Select organization</option>
              {organizations.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
        )}
        {switchError && <p className={styles.switchError} role="alert">{switchError}</p>}
        <div className={styles.navLabel}>WORKSPACE</div>
        <nav className={styles.nav} aria-label="Main navigation">
          {nav.map((item) => {
            const active = item.href === "/" ? pathname === "/" : pathname === item.href || pathname.startsWith(`${item.href}/`);
            const enabled = !item.key || enabledModules.includes(item.key);
            return (
              <Link
                key={item.href}
                href={enabled ? item.href : "#"}
                aria-disabled={!enabled}
                aria-current={active ? "page" : undefined}
                title={!enabled ? `${item.label} is not enabled` : item.label}
                className={`${styles.navItem} ${active ? styles.active : ""} ${!enabled ? styles.disabled : ""}`}
                onClick={(event) => { if (!enabled) event.preventDefault(); }}
              >
                <span aria-hidden="true">{item.icon}</span>{item.label}{!enabled && <small>Off</small>}
              </Link>
            );
          })}
        </nav>
        <div className={styles.sidebarBottom}>
          <Link href="/branches" className={`${styles.navItem} ${pathname === "/branches" ? styles.active : ""}`}><span aria-hidden="true">⌂</span>Branches</Link>
          <Link href="/users" className={`${styles.navItem} ${pathname === "/users" || pathname.startsWith("/users/") ? styles.active : ""}`}><span aria-hidden="true">♙</span>Users & Roles</Link>
          <Link href="/organizations" className={styles.navItem}><span aria-hidden="true">⇄</span>Organizations</Link>
          <Link href="/settings" className={styles.navItem}><span aria-hidden="true">⚙</span>Settings</Link>
          <div className={styles.plan}><span className={styles.planDot} />All systems operational<small>SAANE workspace</small></div>
        </div>
      </aside>
      <main className={styles.main}>
        <header className={styles.topbar}>
          <div className={styles.pageCrumb}><span className={styles.breadcrumb}>Workspace</span><span className={styles.slash}>/</span><b>{pageTitle}</b></div>
          <div className={styles.topActions}>
            <div className={styles.userBlock}>
              <span className={styles.userAvatar}>{user?.firstName?.[0]}{user?.lastName?.[0]}</span>
              <span><b>{user?.firstName} {user?.lastName}</b><small>{user?.email}</small></span>
            </div>
            <button className={styles.logout} onClick={async () => { await logout(); router.replace("/login"); }}>Sign out</button>
          </div>
        </header>
        <div className={styles.content}>{children}</div>
      </main>
    </div>
  );
}
