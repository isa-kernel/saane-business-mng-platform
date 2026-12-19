"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AppShell from "@/components/layout/AppShell";
import { useAuth } from "@/components/providers/AuthProvider";
import { apiRequest } from "@/lib/api";
import type { ApiEnvelope, CurrentOrganization } from "@/types/auth";
import InventoryWorkspace from "@/modules/inventory/InventoryWorkspace";

export default function InventoryPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [organization, setOrganization] = useState<CurrentOrganization | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (loading) return;
    if (!user) { router.replace("/login"); return; }
    apiRequest<ApiEnvelope<{ organization: CurrentOrganization }>>("/api/organizations/current")
      .then((result) => setOrganization(result.data.organization))
      .catch((reason) => setError(reason instanceof Error ? reason.message : "Unable to load organization."));
  }, [loading, user, router]);

  if (loading || (!organization && !error)) return <div className="authFormSide">Loading inventory workspace…</div>;
  if (error || !organization) return <div className="authFormSide">{error || "Organization unavailable."}</div>;
  if (!organization.enabledModules.some((module) => module.key === "inventory")) {
    return <AppShell organizationName={organization.name} enabledModules={organization.enabledModules.map((module) => module.key)}><div className="panel"><h2 className="panelTitle">Inventory is not enabled</h2><p className="muted">An organization administrator can activate this module.</p></div></AppShell>;
  }
  return <AppShell organizationName={organization.name} enabledModules={organization.enabledModules.map((module) => module.key)}><InventoryWorkspace organization={organization} /></AppShell>;
}
