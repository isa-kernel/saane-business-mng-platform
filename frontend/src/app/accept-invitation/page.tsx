"use client";
import { Suspense, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { authRequest } from "@/lib/api";
import type { ApiEnvelope } from "@/types/auth";
import styles from "./AcceptInvitation.module.scss";

function AcceptInvitationForm() {
  const params = useSearchParams();
  const router = useRouter();
  const token = params.get("token") || "";
  const [form, setForm] = useState({ firstName: "", lastName: "", password: "", confirmPassword: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setSuccess("");
    if (!token) { setError("The invitation link is missing its token."); return; }
    if (form.password !== form.confirmPassword) { setError("The passwords do not match."); return; }
    if (form.password.length < 12) { setError("Use a password with at least 12 characters."); return; }
    setBusy(true);
    try {
      const result = await authRequest<ApiEnvelope<{ message: string }>>("/api/invitations/accept", {
        token, firstName: form.firstName.trim(), lastName: form.lastName.trim(), password: form.password,
      });
      setSuccess(result.data.message || "Invitation accepted. You can now sign in.");
      setTimeout(() => router.replace("/login"), 1800);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to accept this invitation."); }
    finally { setBusy(false); }
  }

  return <main className={styles.page}><section className={styles.card}>
    <div className={styles.brand}>SAANE <span>Business Platform</span></div>
    <h1>Join your organization</h1>
    <p className={styles.intro}>Complete your account details to accept the invitation.</p>
    {!token && <div className={styles.error}>This invitation link is missing its token. Open the complete link from your invitation email.</div>}
    {error && <div className={styles.error}>{error}</div>}{success && <div className={styles.success}>{success}</div>}
    <form onSubmit={submit} className={styles.form}>
      <label>First name<input required maxLength={100} value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} /></label>
      <label>Last name<input required maxLength={100} value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} /></label>
      <label>Password<input required type="password" minLength={12} maxLength={128} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="new-password" /><small>At least 12 characters.</small></label>
      <label>Confirm password<input required type="password" minLength={12} maxLength={128} value={form.confirmPassword} onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })} autoComplete="new-password" /></label>
      <button disabled={busy || !token}>{busy ? "Accepting invitation…" : "Accept invitation"}</button>
    </form>
  </section></main>;
}
export default function AcceptInvitationPage() {
  return <Suspense fallback={<main className={styles.page}><p>Loading invitation…</p></main>}><AcceptInvitationForm /></Suspense>;
}
