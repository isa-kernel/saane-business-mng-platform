"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import AppShell from "@/components/layout/AppShell";
import Notice from "@/components/ui/Notice";
import { useAuth } from "@/components/providers/AuthProvider";
import { apiRequest } from "@/lib/api";
import type { ApiEnvelope, CurrentOrganization } from "@/types/auth";
import styles from "./UsersPage.module.scss";

type Branch = { id: string; name: string; code?: string; status?: string };
type Role = { id: string; name: string; code?: string; description?: string; isSystem?: boolean; status?: string };
type Member = {
  membershipId: string;
  userId?: string;
  firstName: string;
  lastName: string;
  email: string;
  status: string;
  roles: Role[];
  branchNames: string[];
};

type InviteForm = { email: string; roleId: string; branchId: string };
const emptyInvite: InviteForm = { email: "", roleId: "", branchId: "" };

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? value as Record<string, unknown> : {};
}
function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}
function arrayFrom<T>(value: unknown, key: string): T[] {
  const root = record(value);
  const candidate = root[key];
  return Array.isArray(candidate) ? candidate as T[] : [];
}
function getError(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}
function normalizeRole(value: unknown): Role {
  const item = record(value);
  return {
    id: text(item.id ?? item.roleId),
    name: text(item.name ?? item.displayName ?? item.code) || "Unnamed role",
    code: text(item.code),
    description: text(item.description),
    isSystem: item.isSystem === true,
    status: text(item.status),
  };
}
function normalizeMember(value: unknown): Member {
  const item = record(value);
  const membership = record(item.membership);
  const user = record(item.user ?? membership.user);
  const rawRoles = item.roles ?? membership.roles ?? item.memberRoles ?? [];
  const rawBranches = item.branches ?? membership.branches ?? item.branchAccess ?? [];
  const roles = Array.isArray(rawRoles) ? rawRoles.map((entry) => normalizeRole(record(entry).role ?? entry)).filter((role) => role.id) : [];
  const branchNames = Array.isArray(rawBranches) ? rawBranches.map((entry) => {
    const branch = record(record(entry).branch ?? entry);
    return text(branch.name ?? branch.branchName);
  }).filter(Boolean) : [];
  return {
    membershipId: text(item.membershipId ?? item.id ?? membership.id),
    userId: text(item.userId ?? user.id),
    firstName: text(item.firstName ?? user.firstName),
    lastName: text(item.lastName ?? user.lastName),
    email: text(item.email ?? user.email),
    status: text(item.status ?? membership.status) || "active",
    roles,
    branchNames,
  };
}

export default function UsersPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [organization, setOrganization] = useState<CurrentOrganization | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [invite, setInvite] = useState<InviteForm>(emptyInvite);
  const [showInvite, setShowInvite] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [orgResult, memberResult, roleResult, branchResult] = await Promise.all([
        apiRequest<ApiEnvelope<{ organization: CurrentOrganization }>>("/api/organizations/current"),
        apiRequest<ApiEnvelope<{ members: unknown[] }>>("/api/organization-admin/members"),
        apiRequest<ApiEnvelope<{ roles: unknown[] }>>("/api/organization-admin/roles"),
        apiRequest<ApiEnvelope<{ branches: Branch[] }>>("/api/organization-admin/branches"),
      ]);
      setOrganization(orgResult.data.organization);
      setMembers((memberResult.data.members || []).map(normalizeMember));
      setRoles((roleResult.data.roles || []).map(normalizeRole).filter((role) => role.id));
      setBranches(branchResult.data.branches || []);
    } catch (reason) {
      setError(getError(reason));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user) { router.replace("/login"); return; }
    void load();
  }, [authLoading, user, router, load]);

  const availableRoles = useMemo(() => roles.filter((role) => role.status !== "inactive"), [roles]);

  function beginInvite() {
    setInvite({ ...emptyInvite, roleId: availableRoles[0]?.id || "" });
    setMessage("");
    setError("");
    setShowInvite(true);
  }

  async function submitInvite(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const body: { email: string; roleId: string; branchId?: string } = {
        email: invite.email.trim().toLowerCase(),
        roleId: invite.roleId,
      };
      if (invite.branchId) body.branchId = invite.branchId;
      await apiRequest("/api/invitations", { method: "POST", body: JSON.stringify(body) });
      setMessage(`Invitation submitted for ${body.email}. The invitation email should be delivered using the configured email service.`);
      setInvite(emptyInvite);
      setShowInvite(false);
      await load();
    } catch (reason) {
      setError(getError(reason));
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(member: Member) {
    if (!member.membershipId) return;
    const nextStatus = member.status === "suspended" ? "active" : "suspended";
    const action = nextStatus === "suspended" ? "Suspend" : "Reactivate";
    if (!window.confirm(`${action} access for ${member.email}?`)) return;
    setBusyId(member.membershipId);
    setError("");
    setMessage("");
    try {
      await apiRequest(`/api/organization-admin/members/${member.membershipId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      setMessage(`${member.email} is now ${nextStatus}.`);
      await load();
    } catch (reason) {
      setError(getError(reason));
    } finally {
      setBusyId("");
    }
  }

  async function assignRole(member: Member, roleId: string) {
    if (!member.membershipId || !roleId) return;
    setBusyId(member.membershipId);
    setError("");
    setMessage("");
    try {
      await apiRequest(`/api/organization-admin/members/${member.membershipId}/roles`, {
        method: "POST",
        body: JSON.stringify({ roleId }),
      });
      setMessage("Role assigned successfully.");
      await load();
    } catch (reason) {
      setError(getError(reason));
    } finally {
      setBusyId("");
    }
  }

  async function removeRole(member: Member, role: Role) {
    if (!member.membershipId) return;
    if (!window.confirm(`Remove the ${role.name} role from ${member.email}?`)) return;
    setBusyId(member.membershipId);
    setError("");
    setMessage("");
    try {
      await apiRequest(`/api/organization-admin/members/${member.membershipId}/roles/${role.id}`, { method: "DELETE" });
      setMessage(`${role.name} role removed.`);
      await load();
    } catch (reason) {
      setError(getError(reason));
    } finally {
      setBusyId("");
    }
  }

  if (authLoading || !user || (loading && !organization)) return <div className="authFormSide">Loading user management…</div>;

  return (
    <AppShell organizationName={organization?.name || "User management"}>
      <div className={styles.workspace}>
        <header className={styles.heading}>
          <div>
            <div className={styles.eyebrow}>ORGANIZATION ADMINISTRATION</div>
            <h1>Users & roles</h1>
            <p>Invite people, manage organization membership and assign existing roles for {organization?.name || "this organization"}.</p>
          </div>
          <button className={styles.primaryButton} onClick={beginInvite} disabled={availableRoles.length === 0}>＋ Invite user</button>
        </header>

        <div className={styles.info}><b>Organization-level access.</b> Each invitation creates access to this organization only. The selected role controls permissions; an optional branch limits the invitation to a branch where supported by the backend.</div>
        {message && <Notice kind="success">{message}</Notice>}
        {error && <Notice>{error}</Notice>}

        {showInvite && (
          <section className={styles.panel}>
            <div className={styles.panelHeading}>
              <div><h2>Invite a user</h2><p>Send an invitation with an initial role and optional branch assignment.</p></div>
              <button type="button" className={styles.closeButton} onClick={() => setShowInvite(false)}>✕</button>
            </div>
            <form className={styles.form} onSubmit={submitInvite}>
              <label>Email address<input type="email" required maxLength={255} value={invite.email} onChange={(event) => setInvite({ ...invite, email: event.target.value })} placeholder="person@company.com" /></label>
              <label>Organization role<select required value={invite.roleId} onChange={(event) => setInvite({ ...invite, roleId: event.target.value })}><option value="" disabled>Select a role</option>{availableRoles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}</select></label>
              <label className={styles.full}>Branch access <span className={styles.optional}>Optional</span><select value={invite.branchId} onChange={(event) => setInvite({ ...invite, branchId: event.target.value })}><option value="">No specific branch selected</option>{branches.filter((branch) => branch.status !== "inactive").map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select><small>The backend invitation contract accepts an optional branch ID. Leave blank if access should not be restricted to one branch.</small></label>
              <div className={styles.formActions}><button type="button" className={styles.secondaryButton} onClick={() => setShowInvite(false)}>Cancel</button><button className={styles.primaryButton} disabled={saving || !invite.roleId}>{saving ? "Sending…" : "Send invitation"}</button></div>
            </form>
          </section>
        )}

        <section className={styles.panel}>
          <div className={styles.panelHeading}>
            <div><h2>Organization members</h2><p>{members.length} {members.length === 1 ? "member" : "members"} returned by the organization.</p></div>
            <button className={styles.secondaryButton} onClick={() => void load()} disabled={loading}>↻ Refresh</button>
          </div>
          {loading ? <p className={styles.empty}>Loading members…</p> : members.length === 0 ? <p className={styles.empty}>No members were returned for this organization.</p> : (
            <div className={styles.memberList}>
              {members.map((member) => (
                <article className={styles.memberCard} key={member.membershipId || member.userId || member.email}>
                  <div className={styles.avatar}>{(member.firstName || member.email || "?").slice(0, 1).toUpperCase()}</div>
                  <div className={styles.memberMain}>
                    <div className={styles.memberHeading}>
                      <div><h3>{[member.firstName, member.lastName].filter(Boolean).join(" ") || "Organization member"}</h3><p>{member.email || "Email unavailable"}</p></div>
                      <span className={`${styles.status} ${member.status === "active" ? styles.active : styles.suspended}`}>{member.status}</span>
                    </div>
                    <div className={styles.roles}>
                      {member.roles.length ? member.roles.map((role) => (
                        <span className={styles.roleChip} key={role.id}>{role.name}<button type="button" aria-label={`Remove ${role.name} role`} title={`Remove ${role.name}`} disabled={busyId === member.membershipId} onClick={() => void removeRole(member, role)}>×</button></span>
                      )) : <span className={styles.noRole}>No role returned</span>}
                      {member.branchNames.length > 0 && <span className={styles.branchText}>Branches: {member.branchNames.join(", ")}</span>}
                    </div>
                    <div className={styles.memberActions}>
                      <select aria-label={`Assign role to ${member.email}`} defaultValue="" disabled={busyId === member.membershipId} onChange={(event) => { const roleId = event.target.value; if (roleId) void assignRole(member, roleId); event.target.value = ""; }}>
                        <option value="">＋ Assign role</option>
                        {availableRoles.filter((role) => !member.roles.some((assigned) => assigned.id === role.id)).map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
                      </select>
                      <button className={styles.secondaryButton} disabled={busyId === member.membershipId} onClick={() => void changeStatus(member)}>{busyId === member.membershipId ? "Saving…" : member.status === "suspended" ? "Reactivate access" : "Suspend access"}</button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className={styles.panel}>
          <div className={styles.panelHeading}><div><h2>Available organization roles</h2><p>Existing roles returned by the backend. Assign them to members above.</p></div></div>
          {roles.length === 0 ? <p className={styles.empty}>No roles were returned. Invitations and role assignment are unavailable until roles are configured.</p> : (
            <div className={styles.roleList}>{roles.map((role) => <div className={styles.roleRow} key={role.id}><div><b>{role.name}</b>{role.description && <p>{role.description}</p>}</div><span>{role.code || (role.isSystem ? "System role" : "Organization role")}</span></div>)}</div>
          )}
          <p className={styles.note}>This frontend batch uses the existing backend operations for listing roles and assigning/removing roles. Creating custom roles and editing individual permission rules are not exposed by the backend administration routes currently available, so those controls are intentionally not fabricated here.</p>
        </section>
      </div>
    </AppShell>
  );
}
