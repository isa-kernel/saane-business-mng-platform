"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/providers/AuthProvider";
import AppShell from "@/components/layout/AppShell";
import Field from "@/components/ui/Field";
import Notice from "@/components/ui/Notice";
import { authRequest } from "@/lib/api";

export default function SettingsPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await authRequest<{ data: { message: string } }>("/api/auth/change-password", { currentPassword, newPassword });
      setMessage(result.data.message);
      setCurrentPassword("");
      setNewPassword("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to change password.");
    } finally {
      setBusy(false);
    }
  }

  if (loading || !user) return <div className="authFormSide">Loading account settings…</div>;

  return (
    <AppShell organizationName="Settings">
      <div className="pageHeading">
        <div><div className="eyebrow">PREFERENCES &amp; SECURITY</div><h1>Account settings</h1><p>Manage your sign-in security.</p></div>
      </div>
      <div className="panel" style={{ maxWidth: 560 }}>
        <h3 className="panelTitle">Change password</h3>
        <p className="muted" style={{ fontSize: 11, margin: "7px 0 20px" }}>Signed in as {user.email}</p>
        {message && <Notice kind="success">{message}</Notice>}
        {error && <Notice>{error}</Notice>}
        <form onSubmit={submit}>
          <Field label="Current password" type="password" required value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} />
          <Field label="New password" type="password" minLength={12} required hint="At least 12 characters and different from your current password." value={newPassword} onChange={(event) => setNewPassword(event.target.value)} />
          <button className="primaryButton" disabled={busy}>{busy ? "Updating…" : "Update password"}</button>
        </form>
      </div>
    </AppShell>
  );
}
