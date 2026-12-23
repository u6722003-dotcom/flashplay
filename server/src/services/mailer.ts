import type { Env } from "../config/env.js";

export type Mail = { to: string; name: string; subject: string; text: string; html: string };
export interface Mailer {
  readonly enabled: boolean; // false: nothing can be sent, so nothing may depend on it
  send(mail: Mail): Promise<void>;
}

// Brevo's HTTPS API, not SMTP: Render's free plan blocks the SMTP ports.
export function createMailer(env: Env, fetchFn: typeof fetch = fetch): Mailer {
  if (env.BREVO_API_KEY && env.MAIL_FROM) {
    return {
      enabled: true,
      async send(mail) {
        const res = await fetchFn("https://api.brevo.com/v3/smtp/email", {
          method: "POST",
          headers: { "api-key": env.BREVO_API_KEY!, "content-type": "application/json", accept: "application/json" },
          body: JSON.stringify({
            sender: { name: "FlashPlay", email: env.MAIL_FROM },
            to: [{ email: mail.to, name: mail.name }],
            subject: mail.subject,
            textContent: mail.text,
            htmlContent: mail.html,
          }),
          signal: AbortSignal.timeout(10_000),
        });
        if (!res.ok) throw new Error(`Brevo answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
      },
    };
  }
  if (env.NODE_ENV === "production") return { enabled: false, async send() {} };
  // Development: print the e-mail, so the confirm link can be opened without a mail account.
  return {
    enabled: true,
    async send(mail) {
      if (env.NODE_ENV !== "test") console.log(`\n--- e-mail (not sent) to ${mail.to}: ${mail.subject}\n${mail.text}\n---`);
    },
  };
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

// `name` is typed by the user, so it is escaped before it goes into HTML.
export function welcomeMail(user: { name: string; email: string }, confirmUrl: string | null): Mail {
  return {
    to: user.email,
    name: user.name,
    subject: confirmUrl ? "Welcome to FlashPlay: confirm your e-mail" : "Welcome to FlashPlay",
    text: `Hi ${user.name},

Welcome to FlashPlay! Upload your lecture material and turn it into flashcards, quizzes and challenges.
${confirmUrl ? `
Confirm your e-mail address so you can add friends (the link works for 24 hours):
${confirmUrl}
` : ""}
If you did not create this account, you can ignore this e-mail.`,
    html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:24px;background:#fdf6ec;color:#101014">
<h1 style="font-size:24px">Welcome to FlashPlay, ${escapeHtml(user.name)}!</h1>
<p>Upload your lecture material and turn it into flashcards, quizzes and challenges.</p>
${confirmUrl ? `<p>Confirm your e-mail address so you can add friends:</p>
<p><a href="${escapeHtml(confirmUrl)}" style="display:inline-block;background:#2e4bff;color:#ffffff;padding:12px 20px;border-radius:10px;font-weight:bold;text-decoration:none">Confirm my e-mail</a></p>` : ""}
<p style="font-size:13px;color:#52525b">${confirmUrl ? "The link works for 24 hours. " : ""}If you did not create this account, you can ignore this e-mail.</p>
</div>`,
  };
}
