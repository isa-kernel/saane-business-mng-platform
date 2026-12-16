import nodemailer from "nodemailer";
import { env } from "../../config/env";

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character] ?? character);
}

async function send(to: string, subject: string, text: string, html: string): Promise<void> {
  if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASSWORD || !env.SMTP_FROM) {
    throw new Error("Email delivery is not configured.");
  }
  const transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD },
  });
  await transporter.sendMail({ from: env.SMTP_FROM, to, subject, text, html });
}

export async function sendVerificationEmail(input: { to: string; firstName: string; token: string }): Promise<void> {
  const url = `${env.FRONTEND_URL.replace(/\/$/, "")}/verify-email?token=${encodeURIComponent(input.token)}`;
  const name = escapeHtml(input.firstName);
  const safeUrl = escapeHtml(url);
  await send(input.to, "Verify your SAANE account",
    `Hello ${input.firstName}, verify your email using this link: ${url}. This link expires in ${env.EMAIL_VERIFICATION_TTL_HOURS} hours.`,
    `<p>Hello ${name},</p><p>Verify your email address to activate your SAANE account.</p><p><a href="${safeUrl}">Verify email address</a></p><p>This link expires in ${env.EMAIL_VERIFICATION_TTL_HOURS} hours.</p>`);
}

export async function sendPasswordResetEmail(input: { to: string; firstName: string; token: string }): Promise<void> {
  const url = `${env.FRONTEND_URL.replace(/\/$/, "")}/reset-password?token=${encodeURIComponent(input.token)}`;
  const name = escapeHtml(input.firstName);
  const safeUrl = escapeHtml(url);
  await send(input.to, "Reset your SAANE password",
    `Hello ${input.firstName}, reset your password using this link: ${url}. This link expires in ${env.PASSWORD_RESET_TTL_MINUTES} minutes. If you did not request this, ignore this email.`,
    `<p>Hello ${name},</p><p>Use the link below to reset your SAANE password.</p><p><a href="${safeUrl}">Reset password</a></p><p>This link expires in ${env.PASSWORD_RESET_TTL_MINUTES} minutes. If you did not request this, ignore this email.</p>`);
}
