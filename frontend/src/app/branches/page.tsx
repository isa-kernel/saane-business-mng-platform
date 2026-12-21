"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AppShell from "@/components/layout/AppShell";
import Notice from "@/components/ui/Notice";
import { useAuth } from "@/components/providers/AuthProvider";
import { apiRequest } from "@/lib/api";
import type { ApiEnvelope, CurrentOrganization } from "@/types/auth";
import styles from "./BranchesPage.module.scss";

type Branch = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  isHeadquarters: boolean;
  status: "active" | "inactive";
  createdAt: string;
};

type BranchForm = {
  code: string;
  name: string;
  description: string;
  email: string;
  phone: string;
  address: string;
};

const emptyForm: BranchForm = { code: "", name: "", description: "", email: "", phone: "", address: "" };

function getError(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

export default function BranchesPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [organization, setOrganization] = useState<CurrentOrganization | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [form, setForm] = useState<BranchForm>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [orgResult, branchResult] = await Promise.all([
        apiRequest<ApiEnvelope<{ organization: CurrentOrganization }>>("/api/organizations/current"),
        apiRequest<ApiEnvelope<{ branches: Branch[] }>>("/api/organization-admin/branches"),
      ]);
      setOrganization(orgResult.data.organization);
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

  function startCreate() {
    setEditingId(null);
    setForm(emptyForm);
    setMessage("");
    setError("");
    setShowForm(true);
  }

  function startEdit(branch: Branch) {
    setEditingId(branch.id);
    setForm({ code: branch.code, name: branch.name, description: branch.description || "", email: branch.email || "", phone: branch.phone || "", address: branch.address || "" });
    setMessage("");
    setError("");
    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
    setEditingId(null);
    setForm(emptyForm);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      if (editingId) {
        await apiRequest(`/api/organization-admin/branches/${editingId}`, { method: "PATCH", body: JSON.stringify(form) });
        setMessage("Branch details updated.");
      } else {
        await apiRequest("/api/organization-admin/branches", { method: "POST", body: JSON.stringify(form) });
        setMessage("Branch created successfully.");
      }
      closeForm();
      await load();
    } catch (reason) {
      setError(getError(reason));
    } finally {
      setSaving(false);
    }
  }

  async function deactivate(branch: Branch) {
    if (branch.isHeadquarters || branch.status === "inactive") return;
    if (!window.confirm(`Deactivate ${branch.name}? It will no longer be available for normal branch operations.`)) return;
    setError("");
    setMessage("");
    try {
      await apiRequest(`/api/organization-admin/branches/${branch.id}/deactivate`, { method: "POST" });
      setMessage(`${branch.name} has been deactivated.`);
      await load();
    } catch (reason) {
      setError(getError(reason));
    }
  }

  if (authLoading || !user || (loading && !organization)) return <div className="authFormSide">Loading branch management…</div>;

  return (
    <AppShell organizationName={organization?.name || "Branch management"}>
      <div className={styles.workspace}>
        <header className={styles.heading}>
          <div>
            <div className={styles.eyebrow}>ORGANIZATION ADMINISTRATION</div>
            <h1>Branch management</h1>
            <p>Create and manage locations belonging to {organization?.name || "your organization"}.</p>
          </div>
          <button className={styles.primaryButton} onClick={startCreate}>＋ Add branch</button>
        </header>

        <div className={styles.info}><b>One organization, multiple branches.</b> Branches created here belong to this organization. They do not create separate organizations or subscriptions.</div>
        {message && <Notice kind="success">{message}</Notice>}
        {error && <Notice>{error}</Notice>}

        {showForm && (
          <section className={styles.formPanel}>
            <div className={styles.panelHeading}><div><h2>{editingId ? "Edit branch" : "Create a branch"}</h2><p>Enter the details for this location.</p></div><button type="button" className={styles.closeButton} onClick={closeForm}>✕</button></div>
            <form onSubmit={submit} className={styles.form}>
              <label>Branch name<input required minLength={2} maxLength={150} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. Kiambu Branch" /></label>
              <label>Branch code<input required minLength={2} maxLength={50} pattern="[A-Za-z0-9_-]+" value={form.code} onChange={e => setForm({ ...form, code: e.target.value.toUpperCase() })} placeholder="e.g. KIAMBU-01" /><small>Use letters, numbers, hyphens or underscores. Must be unique within this organization.</small></label>
              <label>Phone<input maxLength={30} value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} placeholder="Optional phone number" /></label>
              <label>Business email<input type="email" maxLength={255} value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="Optional email" /></label>
              <label className={styles.full}>Address<input maxLength={2000} value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} placeholder="e.g. Kiambu Town, Kiambu County, Kenya" /></label>
              <label className={styles.full}>Description<textarea rows={3} maxLength={2000} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="Optional notes about this branch" /></label>
              <div className={styles.formActions}><button type="button" className={styles.secondaryButton} onClick={closeForm}>Cancel</button><button className={styles.primaryButton} disabled={saving}>{saving ? "Saving…" : editingId ? "Save changes" : "Create branch"}</button></div>
            </form>
          </section>
        )}

        <section className={styles.listPanel}>
          <div className={styles.panelHeading}><div><h2>Organization branches</h2><p>{branches.length} {branches.length === 1 ? "location" : "locations"} registered</p></div><button className={styles.secondaryButton} onClick={() => void load()} disabled={loading}>↻ Refresh</button></div>
          {loading ? <p className={styles.empty}>Loading branches…</p> : branches.length === 0 ? <p className={styles.empty}>No branches were returned for this organization.</p> : (
            <div className={styles.branchList}>
              {branches.map(branch => (
                <article className={styles.branchCard} key={branch.id}>
                  <div className={styles.branchIcon}>{branch.isHeadquarters ? "⌂" : "⌖"}</div>
                  <div className={styles.branchDetails}>
                    <div className={styles.branchTitle}><h3>{branch.name}</h3>{branch.isHeadquarters && <span className={styles.headquarters}>HEAD OFFICE</span>}<span className={`${styles.status} ${branch.status === "active" ? styles.active : styles.inactive}`}>{branch.status}</span></div>
                    <p>{branch.code}{branch.address ? ` · ${branch.address}` : " · Address not provided"}</p>
                    {(branch.phone || branch.email) && <small>{[branch.phone, branch.email].filter(Boolean).join(" · ")}</small>}
                    {branch.description && <small>{branch.description}</small>}
                  </div>
                  <div className={styles.branchActions}><button className={styles.secondaryButton} onClick={() => startEdit(branch)}>Edit</button>{!branch.isHeadquarters && branch.status === "active" && <button className={styles.dangerButton} onClick={() => void deactivate(branch)}>Deactivate</button>}</div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
