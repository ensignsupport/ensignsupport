import { Resend } from "resend";
import { site } from "@/lib/site";
import { first, query, run } from "./db";
import { log, logError } from "./log";

/**
 * Alert emails. Rule (admin-security-requirements.md, item 6): an alert holds a
 * reference number and a link to the admin, never names, health details or
 * anything a person typed.
 *
 * Settings, kept only as Worker variables and secrets:
 *   RESEND_API_KEY  Resend key
 *   EMAIL_FROM      sender, for example "Ensign Support Services <alerts@ensignsupport.com.au>"
 *   ALERT_TO        who gets alerts, comma separated
 *   SITE_URL        the site address, used for admin links
 * Until they are set, alerts wait in the outbox and go out once they are.
 */

export type OutboxKind = "new_referral" | "new_enquiry" | "daily_reminder" | "enquiry_reply" | "login_lockout";

type Message = { to: string[]; subject: string; text: string; html?: string; replyTo?: string };

const BRISBANE = new Intl.DateTimeFormat("en-AU", {
  timeZone: "Australia/Brisbane",
  dateStyle: "medium",
  timeStyle: "short",
});

function siteUrl() {
  return (process.env.SITE_URL ?? "").replace(/\/$/, "");
}

function recipients(): string[] {
  return (process.env.ALERT_TO ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function emailReady(): boolean {
  if (!process.env.SITE_URL || recipients().length === 0) return false;
  return Boolean(
    process.env.EMAIL_SINK_FILE || process.env.EMAIL_SINK_URL || (process.env.RESEND_API_KEY && process.env.EMAIL_FROM),
  );
}

/**
 * The frame the alerts to Andrew share. Written as tables with the styles on
 * each tag, because mail clients drop stylesheets, and the colours are spelled
 * out because an email cannot read a CSS variable. They are the brand's own,
 * taken from app/tokens.css: indigo-950 for the band, ink for the words,
 * indigo-900 for the button, and the pill shape every button on the site has.
 *
 * Andrew's replies to the public are deliberately not wrapped in this. A
 * person's answer should read like a person wrote it, not like a notice.
 */
function frame(lead: string, action?: { href: string; label: string }): string {
  const button = action
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 0;"><tr>
           <td style="background:#15294A;border-radius:999px;">
             <a href="${action.href}" style="display:inline-block;padding:12px 24px;color:#FFFFFF;font-size:14px;font-weight:600;text-decoration:none;">${action.label}</a>
           </td></tr></table>`
    : "";
  return `<!doctype html>
<html lang="en-AU"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;padding:0;background:#FAFBFC;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FAFBFC;padding:24px 12px;">
<tr><td align="center">
<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px;background:#FFFFFF;border:1px solid #E4E8ED;border-radius:14px;overflow:hidden;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;">
<tr><td style="background:#0F1E33;padding:18px 28px;">
<span style="color:#FFFFFF;font-size:16px;font-weight:600;letter-spacing:-0.01em;">${site.name}</span>
</td></tr>
<tr><td style="padding:28px;color:#111820;font-size:15px;line-height:1.6;">
<p style="margin:0;">${lead}</p>
${button}
</td></tr>
<tr><td style="padding:0 28px 26px;">
<p style="margin:0 0 10px;color:#556274;font-size:12px;line-height:1.5;">This email has no personal details in it, to keep them private. Sign in to the admin area to read them.</p>
<p style="margin:0;color:#7A8390;font-size:12px;">${site.name} &middot; ABN ${site.abn}</p>
</td></tr>
</table></td></tr></table></body></html>`;
}

function compose(kind: Exclude<OutboxKind, "enquiry_reply">, ref: string | null, count?: number): Message {
  const footer = "\n\nThis email has no personal details in it, to keep them private. Sign in to the admin area to read them.";
  if (kind === "new_referral") {
    return {
      to: recipients(),
      subject: `New referral ${ref}`,
      text: `A new referral (${ref}) has come in through the website.\n\nOpen it: ${siteUrl()}/admin/referrals?ref=${ref}${footer}`,
      html: frame(`A new referral (<strong>${ref}</strong>) has come in through the website.`, {
        href: `${siteUrl()}/admin/referrals?ref=${ref}`,
        label: "Open the referral",
      }),
    };
  }
  if (kind === "new_enquiry") {
    return {
      to: recipients(),
      subject: `New enquiry ${ref}`,
      text: `A new enquiry (${ref}) has come in through the Contact page.\n\nOpen it: ${siteUrl()}/admin/enquiries?ref=${ref}${footer}`,
      html: frame(`A new enquiry (<strong>${ref}</strong>) has come in through the Contact page.`, {
        href: `${siteUrl()}/admin/enquiries?ref=${ref}`,
        label: "Open the enquiry",
      }),
    };
  }
  if (kind === "login_lockout") {
    return {
      to: recipients(),
      subject: "Admin sign in locked after failed attempts",
      text:
        `At ${BRISBANE.format(new Date())} (Brisbane time) the admin sign in was locked for 15 minutes after several wrong passphrases.\n\n` +
        `If this was you, wait 15 minutes and try again. If it was not, someone may be guessing: tell Archway Automation so the passphrase can be changed.`,
      html: frame(
        `At <strong>${BRISBANE.format(new Date())}</strong> (Brisbane time) the admin sign in was locked for 15 minutes after several wrong passphrases.<br><br>` +
          `If this was you, wait 15 minutes and try again. If it was not, someone may be guessing: tell Archway Automation so the passphrase can be changed.`,
      ),
    };
  }
  const n = count ?? 0;
  return {
    to: recipients(),
    subject: `${n} referral${n === 1 ? "" : "s"} still marked New`,
    text: `${n} referral${n === 1 ? " has" : "s have"} been marked New for more than 24 hours.\n\nOpen the list: ${siteUrl()}/admin/referrals?status=new${footer}`,
    html: frame(`<strong>${n}</strong> referral${n === 1 ? " has" : "s have"} been marked New for more than 24 hours.`, {
      href: `${siteUrl()}/admin/referrals?status=new`,
      label: "Open the list",
    }),
  };
}

async function deliver(message: Message, idempotencyKey: string): Promise<string> {
  const sunk = JSON.stringify({ ...message, idempotencyKey });
  // The browser tests collect emails over HTTP, because a Worker has no
  // filesystem to write to. scripts/test-server.mjs listens and writes the file.
  if (process.env.EMAIL_SINK_URL) {
    const response = await fetch(process.env.EMAIL_SINK_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: sunk,
    });
    if (!response.ok) throw new Error(`Email sink: ${response.status}`);
    return `sink-${idempotencyKey}`;
  }
  // The unit tests run in Node, so they can write the file directly. Loaded
  // only when that is switched on, so node:fs never reaches the Worker bundle.
  if (process.env.EMAIL_SINK_FILE) {
    const { appendFileSync } = await import("node:fs");
    appendFileSync(process.env.EMAIL_SINK_FILE, sunk + "\n");
    return `sink-${idempotencyKey}`;
  }
  const resend = new Resend(process.env.RESEND_API_KEY);
  const { data, error } = await resend.emails.send(
    {
      from: process.env.EMAIL_FROM!,
      to: message.to,
      subject: message.subject,
      text: message.text,
      ...(message.html ? { html: message.html } : {}),
      ...(message.replyTo ? { replyTo: message.replyTo } : {}),
    },
    { idempotencyKey },
  );
  if (error || !data) throw new Error(`Resend: ${error?.name ?? "no response"}`);
  return data.id;
}

/**
 * Andrew's reply to an enquiry, sent from Ensign's address to the person who
 * asked. Their own answer goes back to Andrew's inbox (REPLY_TO, or the first
 * ALERT_TO address). The text is exactly what Andrew wrote in the admin.
 */
async function composeReply(messageId: number): Promise<Message | null> {
  const row = await first<{ body: string; email: string; name: string }>(
    `SELECT m.body, e.email, e.name FROM enquiry_messages m JOIN enquiries e ON e.id = m.enquiry_id WHERE m.id = ?`,
    [messageId],
  );
  if (!row) return null;
  const replyTo = (process.env.REPLY_TO ?? "").trim() || recipients()[0];
  return {
    to: [row.email],
    subject: "Re: your enquiry to Ensign Support Services",
    text: `${row.body}\n\nEnsign Support Services`,
    replyTo,
  };
}

/**
 * Sends every alert still waiting. Safe to run at any time: each alert carries
 * an idempotency key, so a retry never sends the same alert twice.
 *
 * Newest first, because this runs right after someone sends a form or a reply
 * and that alert is the one Andrew needs now. Oldest first put it behind the
 * backlog, so a referral sat unannounced until the hour turned over. Anything
 * older still goes out, on this run if it fits or on the hourly job, which
 * takes 50 at a time.
 */
export async function processOutbox(limit = 20): Promise<{ sent: number; failed: number; waiting: number }> {
  if (!emailReady()) {
    const row = await first<{ count: number }>(`SELECT count(*) AS count FROM email_outbox WHERE status = 'pending'`);
    const count = row?.count ?? 0;
    log("email.not_configured", { waiting: count });
    return { sent: 0, failed: 0, waiting: count };
  }
  const rows = await query<{ id: number; kind: OutboxKind; ref: string | null; attempts: number; message_id: number | null }>(
    `SELECT id, kind, ref, attempts, message_id FROM email_outbox
      WHERE status = 'pending' AND attempts < 8
      ORDER BY created_at DESC LIMIT ?`,
    [limit],
  );
  let sent = 0;
  let failed = 0;
  for (const row of rows) {
    try {
      const count =
        row.kind === "daily_reminder"
          ? ((
              await first<{ count: number }>(
                `SELECT count(*) AS count FROM referrals
                  WHERE status = 'new' AND created_at < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-24 hours')`,
              )
            )?.count ?? 0)
          : undefined;
      // The count is read now, not when the reminder was queued, so a reminder
      // held up by an outage or a missing setting can arrive with nothing left
      // to report. Andrew never gets an email saying 0.
      if (row.kind === "daily_reminder" && count === 0) {
        await run(
          `UPDATE email_outbox SET status = 'sent', sent_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`,
          [row.id],
        );
        log("email.reminder_dropped", { ref: row.ref });
        continue;
      }
      let message: Message | null;
      if (row.kind === "enquiry_reply") {
        message = row.message_id ? await composeReply(row.message_id) : null;
        if (!message) throw new Error("reply not found");
      } else {
        message = compose(row.kind, row.ref, count);
      }
      const providerId = await deliver(message, `outbox-${row.id}`);
      if (row.message_id) {
        await run(`UPDATE enquiry_messages SET delivery_status = 'sent', email_id = ?2 WHERE id = ?1`, [row.message_id, providerId]);
      }
      await run(
        `UPDATE email_outbox
            SET status = 'sent', sent_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), attempts = attempts + 1, provider_id = ?2
          WHERE id = ?1`,
        [row.id, providerId],
      );
      log("email.sent", { kind: row.kind, ref: row.ref });
      sent++;
    } catch (error) {
      const attempts = row.attempts + 1;
      await run(`UPDATE email_outbox SET attempts = ?2, last_error = ?3, status = ?4 WHERE id = ?1`, [
        row.id,
        attempts,
        error instanceof Error ? error.message.slice(0, 200) : "error",
        attempts >= 8 ? "failed" : "pending",
      ]);
      if (attempts >= 8 && row.message_id) {
        await run(`UPDATE enquiry_messages SET delivery_status = 'failed' WHERE id = ?`, [row.message_id]);
      }
      logError("email.failed", error, { kind: row.kind, ref: row.ref, attempts });
      failed++;
    }
  }
  return { sent, failed, waiting: rows.length - sent - failed };
}

/** Queue the daily reminder, only when something has been New for over 24 hours. */
export async function queueDailyReminder(): Promise<boolean> {
  const row = await first<{ count: number }>(
    `SELECT count(*) AS count FROM referrals
      WHERE status = 'new' AND created_at < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-24 hours')`,
  );
  if ((row?.count ?? 0) === 0) return false;
  await run(`INSERT INTO email_outbox (kind) VALUES ('daily_reminder')`);
  return true;
}

/**
 * Sent straight away, not through the outbox, because it is used when the
 * database itself could not be reached. Holds the time only.
 */
export async function sendSaveFailedAlert(form: "referral" | "enquiry") {
  if (!emailReady()) {
    log("email.save_failed_alert_skipped", { form });
    return;
  }
  const when = BRISBANE.format(new Date());
  const message: Message = {
    to: recipients(),
    subject: `Website: a ${form} could not be saved`,
    text:
      `At ${when} (Brisbane time) someone sent a ${form} and the website could not save it, even after trying again.\n\n` +
      `Their details were not kept. They were asked to try again or get in touch another way.\n\n` +
      `Please check the website, or ask Archway Automation to look at it.`,
  };
  try {
    // One alert per form per 15 minutes at most, however many visitors hit the outage.
    await deliver(message, `save-failed-${form}-${Math.floor(Date.now() / 900_000)}`);
    log("email.save_failed_alert_sent", { form });
  } catch (error) {
    logError("email.save_failed_alert_failed", error, { form });
  }
}
