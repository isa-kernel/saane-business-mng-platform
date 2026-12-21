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
type Role = { id: string; name: string; description?: string | null; isSystem: boolean; isActive: boolean; permissionIds: string[] };
type Permission = { id: string; key: string; name: string; description?: string | null };
type MemberRole = { roleId: string; roleName: string; branchId: string | null };
type Member = { membershipId: string; userId: string; firstName: string; lastName: string; email: string; membershipStatus: string; userStatus: string; roles: MemberRole[] };
type PermissionGroup = { title: string; items: Permission[] };

function getError(error: unknown) { return error instanceof Error ? error.message : "Something went wrong. Please try again."; }
function groupPermissions(items: Permission[]): PermissionGroup[] {
  const groups = new Map<string, Permission[]>();
  for (const item of items) {
    const prefix = item.key.split(".")[0] || "other";
    const title = prefix === "pos" ? "Point of Sale" : prefix.charAt(0).toUpperCase() + prefix.slice(1);
    groups.set(title, [...(groups.get(title) || []), item]);
  }
  return [...groups.entries()].map(([title, grouped]) => ({ title, items: grouped }));
}

export default function UsersPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [organization, setOrganization] = useState<CurrentOrganization | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [showInvite, setShowInvite] = useState(false);
  const [showRole, setShowRole] = useState(false);
  const [invite, setInvite] = useState({ email: "", roleId: "", branchId: "" });
  const [roleForm, setRoleForm] = useState({ id: "", name: "", description: "", permissionIds: [] as string[] });

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [orgResult, memberResult, roleResult, branchResult, permissionResult] = await Promise.all([
        apiRequest<ApiEnvelope<{ organization: CurrentOrganization }>>("/api/organizations/current"),
        apiRequest<ApiEnvelope<{ members: Member[] }>>("/api/organization-admin/members"),
        apiRequest<ApiEnvelope<{ roles: Role[] }>>("/api/organization-admin/roles"),
        apiRequest<ApiEnvelope<{ branches: Branch[] }>>("/api/organization-admin/branches"),
        apiRequest<ApiEnvelope<{ permissions: Permission[] }>>("/api/organization-admin/permissions"),
      ]);
      setOrganization(orgResult.data.organization);
      setMembers(memberResult.data.members || []);
      setRoles(roleResult.data.roles || []);
      setBranches(branchResult.data.branches || []);
      setPermissions(permissionResult.data.permissions || []);
    } catch (reason) { setError(getError(reason)); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user) { router.replace("/login"); return; }
    void load();
  }, [authLoading, user, router, load]);

  const permissionGroups = useMemo(() => groupPermissions(permissions), [permissions]);
  const activeRoles = roles.filter((role) => role.isActive);

  function startInvite() {
    setInvite({ email: "", roleId: activeRoles[0]?.id || "", branchId: "" });
    setShowInvite(true); setShowRole(false); setError(""); setMessage("");
  }
  async function submitInvite(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(""); setMessage("");
    try {
      const body: { email: string; roleId: string; branchId?: string } = { email: invite.email.trim().toLowerCase(), roleId: invite.roleId };
      if (invite.branchId) body.branchId = invite.branchId;
      const result = await apiRequest<ApiEnvelope<{ invitation: { email: string; expiresAt: string }; message: string }>>("/api/invitations", { method: "POST", body: JSON.stringify(body) });
      setMessage(`Invitation sent to ${result.data.invitation.email}. Ask the invitee to open the email and accept it before signing in.`);
      setShowInvite(false); await load();
    } catch (reason) { setError(getError(reason)); }
    finally { setSaving(false); }
  }

  function startCreateRole() {
    setRoleForm({ id: "", name: "", description: "", permissionIds: [] });
    setShowRole(true); setShowInvite(false); setError(""); setMessage("");
  }
  function startEditRole(role: Role) {
    setRoleForm({ id: role.id, name: role.name, description: role.description || "", permissionIds: role.permissionIds || [] });
    setShowRole(true); setShowInvite(false); setError(""); setMessage("");
  }
  function togglePermission(permissionId: string) {
    setRoleForm((current) => ({ ...current, permissionIds: current.permissionIds.includes(permissionId) ? current.permissionIds.filter((id) => id !== permissionId) : [...current.permissionIds, permissionId] }));
  }
  function toggleGroup(group: PermissionGroup, checked: boolean) {
    setRoleForm((current) => {
      const ids = new Set(current.permissionIds);
      group.items.forEach((item) => checked ? ids.add(item.id) : ids.delete(item.id));
      return { ...current, permissionIds: [...ids] };
    });
  }
  async function submitRole(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(""); setMessage("");
    try {
      const body = { name: roleForm.name.trim(), description: roleForm.description.trim(), permissionIds: roleForm.permissionIds };
      const path = roleForm.id ? `/api/organization-admin/roles/${roleForm.id}` : "/api/organization-admin/roles";
      const method = roleForm.id ? "PATCH" : "POST";
      await apiRequest(path, { method, body: JSON.stringify(body) });
      setMessage(roleForm.id ? "Role updated." : "Role created.");
      setShowRole(false); await load();
    } catch (reason) { setError(getError(reason)); }
    finally { setSaving(false); }
  }
  async function assignRole(member: Member, roleId: string, branchId: string) {
    setBusyId(member.membershipId); setError(""); setMessage("");
    try {
      const body: { roleId: string; branchId?: string } = { roleId };
      if (branchId) body.branchId = branchId;
      await apiRequest(`/api/organization-admin/members/${member.membershipId}/roles`, { method: "POST", body: JSON.stringify(body) });
      setMessage("Role assigned successfully."); await load();
    } catch (reason) { setError(getError(reason)); }
    finally { setBusyId(""); }
  }
  async function removeRole(member: Member, role: MemberRole) {
    if (!window.confirm(`Remove ${role.roleName} from ${member.email}${role.branchId ? " for this branch" : ""}?`)) return;
    setBusyId(member.membershipId); setError(""); setMessage("");
    try {
      const query = role.branchId ? `?branchId=${encodeURIComponent(role.branchId)}` : "";
      await apiRequest(`/api/organization-admin/members/${member.membershipId}/roles/${role.roleId}${query}`, { method: "DELETE" });
      setMessage("Role removed."); await load();
    } catch (reason) { setError(getError(reason)); }
    finally { setBusyId(""); }
  }
  async function changeStatus(member: Member) {
    const status = member.membershipStatus === "suspended" ? "active" : "suspended";
    if (!window.confirm(`${status === "active" ? "Reactivate" : "Suspend"} ${member.email}?`)) return;
    setBusyId(member.membershipId); setError(""); setMessage("");
    try {
      await apiRequest(`/api/organization-admin/members/${member.membershipId}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
      setMessage(`Membership ${status}.`); await load();
    } catch (reason) { setError(getError(reason)); }
    finally { setBusyId(""); }
  }

  if (authLoading || !user || (loading && !organization)) return <div className="authFormSide">Loading user management…</div>;
  return <AppShell organizationName={organization?.name || "User management"}>
    <div className={styles.workspace}>
      <header className={styles.heading}>
        <div><div className={styles.eyebrow}>ORGANIZATION ADMINISTRATION</div><h1>Users & roles</h1><p>Invite team members and control exactly what they can access in {organization?.name || "this organization"}.</p></div>
        <div className={styles.headerActions}><button className={styles.secondaryButton} onClick={startCreateRole}>＋ Create role</button><button className={styles.primaryButton} onClick={startInvite} disabled={!activeRoles.length}>＋ Invite user</button></div>
      </header>
      <div className={styles.info}><b>How access works:</b> A role is a named set of permissions. Assigning a role grants those permissions. An optional branch on an invitation or role assignment scopes that role to that branch. The backend still enforces every permission.</div>
      {message && <Notice kind="success">{message}</Notice>}{error && <Notice>{error}</Notice>}
      {showInvite && <section className={styles.panel}>
        <div className={styles.panelHeading}><div><h2>Invite a user</h2><p>The invitee receives an email link to create their account and join this organization.</p></div><button className={styles.closeButton} type="button" onClick={() => setShowInvite(false)}>✕</button></div>
        <form className={styles.form} onSubmit={submitInvite}>
          <label>Email address<input type="email" required value={invite.email} onChange={(e) => setInvite({ ...invite, email: e.target.value })} placeholder="person@company.com" /></label>
          <label>Role<select required value={invite.roleId} onChange={(e) => setInvite({ ...invite, roleId: e.target.value })}><option value="" disabled>Select a role</option>{activeRoles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}</select></label>
          <label className={styles.full}>Branch scope <span className={styles.optional}>Optional</span><select value={invite.branchId} onChange={(e) => setInvite({ ...invite, branchId: e.target.value })}><option value="">Entire organization (role not branch-restricted)</option>{branches.filter((branch) => branch.status === "active").map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select><small>Choose a branch to attach the invited role to that branch. Leave blank for organization-wide role assignment.</small></label>
          <div className={styles.formActions}><button type="button" className={styles.secondaryButton} onClick={() => setShowInvite(false)}>Cancel</button><button className={styles.primaryButton} disabled={saving || !invite.roleId}>{saving ? "Sending…" : "Send invitation"}</button></div>
        </form>
      </section>}
      {showRole && <section className={styles.panel}>
        <div className={styles.panelHeading}><div><h2>{roleForm.id ? "Edit role" : "Create role"}</h2><p>Choose the exact permissions this role should have.</p></div><button type="button" className={styles.closeButton} onClick={() => setShowRole(false)}>✕</button></div>
        <form onSubmit={submitRole} className={styles.roleForm}>
          <div className={styles.form}>
            <label>Role name<input required minLength={2} maxLength={100} value={roleForm.name} onChange={(e) => setRoleForm({ ...roleForm, name: e.target.value })} placeholder="e.g. Branch Manager" /></label>
            <label>Description<input maxLength={1000} value={roleForm.description} onChange={(e) => setRoleForm({ ...roleForm, description: e.target.value })} placeholder="What this role is responsible for" /></label>
          </div>
          <div className={styles.permissionHeader}><h3>Permissions ({roleForm.permissionIds.length} selected)</h3><span>Choose only what this role needs.</span></div>
          <div className={styles.permissionGroups}>
            {permissionGroups.map((group) => {
              const selectedCount = group.items.filter((item) => roleForm.permissionIds.includes(item.id)).length;
              return <div className={styles.permissionGroup} key={group.title}>
                <div className={styles.groupTitle}><b>{group.title}</b><label><input type="checkbox" checked={selectedCount === group.items.length} onChange={(e) => toggleGroup(group, e.target.checked)} /> Select all</label></div>
                <div className={styles.permissionGrid}>{group.items.map((permission) => <label className={styles.permissionItem} key={permission.id}><input type="checkbox" checked={roleForm.permissionIds.includes(permission.id)} onChange={() => togglePermission(permission.id)} /><span><b>{permission.name}</b><small>{permission.description || permission.key}</small></span></label>)}</div>
              </div>;
            })}
          </div>
          <div className={styles.formActions}><button type="button" className={styles.secondaryButton} onClick={() => setShowRole(false)}>Cancel</button><button className={styles.primaryButton} disabled={saving || roleForm.permissionIds.length === 0}>{saving ? "Saving…" : roleForm.id ? "Save role" : "Create role"}</button></div>
        </form>
      </section>}
      <section className={styles.panel}>
        <div className={styles.panelHeading}><div><h2>Organization members</h2><p>{members.length} member records.</p></div><button className={styles.secondaryButton} onClick={() => void load()} disabled={loading}>↻ Refresh</button></div>
        {loading ? <p className={styles.empty}>Loading members…</p> : !members.length ? <p className={styles.empty}>No members found.</p> : <div className={styles.memberList}>{members.map((member) => <article className={styles.memberCard} key={member.membershipId}>
          <div className={styles.avatar}>{(member.firstName || member.email || "?")[0].toUpperCase()}</div>
          <div className={styles.memberMain}><div className={styles.memberHeading}><div><h3>{[member.firstName, member.lastName].filter(Boolean).join(" ") || "Member"}</h3><p>{member.email}</p></div><span className={`${styles.status} ${member.membershipStatus === "active" ? styles.active : styles.suspended}`}>{member.membershipStatus}</span></div>
            <div className={styles.roles}>{member.roles.length ? member.roles.map((role) => <span className={styles.roleChip} key={`${role.roleId}-${role.branchId || "org"}`}>{role.roleName}{role.branchId ? ` · ${branches.find((b) => b.id === role.branchId)?.name || "Branch"}` : ""}<button type="button" title="Remove role" onClick={() => void removeRole(member, role)} disabled={busyId === member.membershipId}>×</button></span>) : <span className={styles.noRole}>No role assigned</span>}</div>
            <div className={styles.memberActions}><select aria-label={`Assign role to ${member.email}`} defaultValue="" disabled={busyId === member.membershipId} onChange={(e) => { const roleId = e.target.value; if (roleId) void assignRole(member, roleId, ""); e.currentTarget.value = ""; }}><option value="">＋ Assign organization role</option>{activeRoles.filter((r) => !member.roles.some((a) => a.roleId === r.id && !a.branchId)).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select><select aria-label={`Assign branch role to ${member.email}`} defaultValue="" disabled={busyId === member.membershipId} onChange={(e) => { const value = e.target.value; if (value) { const [roleId, branchId] = value.split("|"); void assignRole(member, roleId, branchId); } e.currentTarget.value = ""; }}><option value="">＋ Assign branch role</option>{activeRoles.flatMap((r) => branches.filter((b) => b.status === "active" && !member.roles.some((a) => a.roleId === r.id && a.branchId === b.id)).map((b) => <option key={`${r.id}|${b.id}`} value={`${r.id}|${b.id}`}>{r.name} · {b.name}</option>))}</select><button className={styles.secondaryButton} disabled={busyId === member.membershipId} onClick={() => void changeStatus(member)}>{member.membershipStatus === "suspended" ? "Reactivate" : "Suspend access"}</button></div>
          </div>
        </article>)}</div>}
      </section>
      <section className={styles.panel}>
        <div className={styles.panelHeading}><div><h2>Organization roles</h2><p>Roles are reusable permission sets. System roles cannot be edited.</p></div></div>
        {!roles.length ? <p className={styles.empty}>No roles returned.</p> : <div className={styles.roleList}>{roles.map((role) => <div className={styles.roleRow} key={role.id}><div><b>{role.name}</b>{role.description && <p>{role.description}</p>}<small>{role.permissionIds?.length || 0} permissions</small></div><div className={styles.roleRight}><span>{role.isSystem ? "System role" : "Custom role"}</span>{!role.isSystem && <button className={styles.secondaryButton} onClick={() => startEditRole(role)}>Edit permissions</button>}</div></div>)}</div>}
      </section>
    </div>
  </AppShell>;
}
