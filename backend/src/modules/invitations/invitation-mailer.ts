import nodemailer from "nodemailer";
import { env } from "../../config/env";
import { InvitationError } from "./invitation.errors";

export async function sendInvitationEmail(input: { to: string; organizationName: string; token: string; expiresAt: Date }): Promise<void> {
  if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASSWORD || !env.SMTP_FROM) {
    throw new InvitationError("Email delivery is not configured. Configure the SMTP environment variables before sending invitations.", 503, "EMAIL_DELIVERY_NOT_CONFIGURED");
  }
  const transporter = nodemailer.createTransport({ host: env.SMTP_HOST, port: env.SMTP_PORT, secure: env.SMTP_SECURE, auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } });
  const acceptUrl = `${env.FRONTEND_URL.replace(/\/$/, "")}/accept-invitation?token=${encodeURIComponent(input.token)}`;
  await transporter.sendMail({ from: env.SMTP_FROM, to: input.to, subject: `Invitation to join ${input.organizationName}`, text: `You have been invited to join ${input.organizationName}. Accept the invitation using this link: ${acceptUrl}

This invitation expires on ${input.expiresAt.toISOString()}. If you were not expecting this invitation, you can ignore this email.`, html: `<p>You have been invited to join <strong>${escapeHtml(input.organizationName)}</strong>.</p><p><a href="${escapeHtml(acceptUrl)}">Accept invitation</a></p><p>This invitation expires on ${input.expiresAt.toISOString()}.</p><p>If you were not expecting this invitation, you can ignore this email.</p>` });
}
function escapeHtml(value: string): string { return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] ?? character); }
