/**
 * Sends the "reset your password" email.
 *
 * Three modes, chosen by environment:
 *  - SMTP configured (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM): sends a real email.
 *  - test (NODE_ENV=test): nothing is sent; the message is pushed into `outbox` so tests can
 *    read the link.
 *  - otherwise (development without SMTP): the link is printed in the server terminal, so the
 *    flow works locally with no email account.
 */
import nodemailer from 'nodemailer';

export const outbox = [];

let transporter;
function getTransporter() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_HOST || !SMTP_PORT || !SMTP_USER || !SMTP_PASS || !process.env.MAIL_FROM) return null;
  transporter ??= nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT),
    secure: Number(SMTP_PORT) === 465, // 465 = TLS from the start; 587 upgrades with STARTTLS
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });
  return transporter;
}

export async function sendPasswordResetEmail(to, link) {
  if (process.env.NODE_ENV === 'test') {
    outbox.push({ to, link });
    return;
  }

  const smtp = getTransporter();
  if (!smtp) {
    console.log(`\n[mail] SMTP not configured. Password reset link for ${to}:\n${link}\n`);
    return;
  }

  await smtp.sendMail({
    from: process.env.MAIL_FROM,
    to,
    subject: 'Reset your KiranaProjector password',
    text: `Someone asked to reset the password for this account.\n\nOpen this link within 30 minutes to choose a new password:\n${link}\n\nIf this wasn't you, ignore this email; your password won't change.`,
    html: `<p>Someone asked to reset the password for this account.</p>
<p><a href="${link}">Choose a new password</a> (the link works once, for 30 minutes).</p>
<p>If this wasn't you, ignore this email; your password won't change.</p>`,
  });
}
