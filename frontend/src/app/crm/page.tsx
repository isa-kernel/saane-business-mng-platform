"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AppShell from "@/components/layout/AppShell";
import { useAuth } from "@/components/providers/AuthProvider";
import { apiRequest } from "@/lib/api";
import type { ApiEnvelope, CurrentOrganization } from "@/types/auth";
import CrmWorkspace from "@/modules/crm/CrmWorkspace";
export default function CrmPage() {
  const router = useRouter(); const { user, loading } = useAuth();
  const [organization, setOrganization] = useState<CurrentOrganization | null>(null); const [error, setError] = useState("");
  useEffect(() => { if (loading) return; if (!user) { router.replace("/login"); return; } apiRequest<ApiEnvelope<{ organization: CurrentOrganization }>>("/api/organizations/current").then(r => setOrganization(r.data.organization)).catch(e => setError(e instanceof Error ? e.message : "Unable to load organization.")); }, [loading, user, router]);
  if (loading || (!organization && !error)) return <div className="authFormSide">Loading CRM workspace…</div>;
  if (!organization || error) return <div className="authFormSide">{error || "Organization unavailable."}</div>;
  const enabled = organization.enabledModules.map(m => m.key);
  return <AppShell organizationName={organization.name} enabledModules={enabled}>{enabled.includes("crm") ? <CrmWorkspace organization={organization} /> : <div className="panel"><h2 className="panelTitle">CRM is not enabled</h2><p className="muted">An organization administrator can activate this module.</p></div>}</AppShell>;
}
