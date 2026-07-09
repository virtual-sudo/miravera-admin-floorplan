/**
 * notify-company-status — company registration & status emails via Resend
 *
 * Deploy:
 *   supabase --profile vsph functions deploy notify-company-status --no-verify-jwt
 *
 * Secrets:
 *   RESEND_API_KEY, RESEND_FROM_EMAIL, APP_URL
 *
 * Trigger: run supabase/company_email_trigger.sql in SQL Editor (pg_net → this function)
 * Or: Database Webhooks on companies INSERT + UPDATE pointing to this function URL
 */

import "jsr:@supabase/functions-js/edge-runtime.d.ts";

interface CompanyRecord {
  id: string;
  company_name: string;
  email: string;
  contact_name: string;
  status: "pending" | "approved" | "rejected";
}

interface WebhookPayload {
  type?: string;
  table?: string;
  schema?: string;
  record?: CompanyRecord;
  old_record?: CompanyRecord | null;
  event?: string;
  source?: string;
}

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function buildPendingEmail(company: CompanyRecord) {
  return {
    subject: "VSPH — Registration received (pending approval)",
    html: `
      <p>Hello ${company.contact_name},</p>
      <p>Thank you for registering <strong>${company.company_name}</strong> with the VSPH Interactive Floor Plan Admin Portal.</p>
      <p>Your application is <strong>pending review</strong>. We will email you again when it is approved or if we need to follow up.</p>
      <p>This usually takes 1–2 business days.</p>
      <p>Thank you,<br/>VSPH Team</p>
    `,
  };
}

function buildApprovedEmail(company: CompanyRecord, appUrl: string) {
  const loginUrl = `${appUrl.replace(/\/$/, "")}/login`;
  return {
    subject: "VSPH — Your account has been approved",
    html: `
      <p>Hello ${company.contact_name},</p>
      <p>Great news — <strong>${company.company_name}</strong> has been approved.</p>
      <p>You can now sign in and access your floor plan editor:</p>
      <p><a href="${loginUrl}">${loginUrl}</a></p>
      <p>Thank you,<br/>VSPH Team</p>
    `,
  };
}

function buildRejectedEmail(company: CompanyRecord) {
  return {
    subject: "VSPH — Your registration was not approved",
    html: `
      <p>Hello ${company.contact_name},</p>
      <p>Thank you for registering <strong>${company.company_name}</strong> with VSPH.</p>
      <p>After review, your application was not approved at this time.</p>
      <p>If you have questions, please contact the VSPH team.</p>
      <p>Thank you,<br/>VSPH Team</p>
    `,
  };
}

async function sendResendEmail(
  apiKey: string,
  from: string,
  to: string,
  subject: string,
  html: string,
) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from, to: [to], subject, html }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(`Resend error: ${JSON.stringify(data)}`);
  }
  return data;
}

function normalizePayload(raw: WebhookPayload): {
  eventType: string;
  record: CompanyRecord;
  oldRecord: CompanyRecord | null;
} | null {
  const record = raw.record;
  if (!record?.email || !record?.status) return null;

  const eventType = raw.type ?? raw.event ?? (raw.source === "client" ? "INSERT" : "");
  return {
    eventType: eventType.toUpperCase(),
    record,
    oldRecord: raw.old_record ?? null,
  };
}

function resolveEmailContent(
  eventType: string,
  record: CompanyRecord,
  oldRecord: CompanyRecord | null,
  appUrl: string,
): { subject: string; html: string; reason: string } | null {
  if (eventType === "INSERT" && record.status === "pending") {
    const content = buildPendingEmail(record);
    return { ...content, reason: "registration_pending" };
  }

  if (eventType === "UPDATE") {
    const oldStatus = oldRecord?.status;
    const newStatus = record.status;
    if (oldStatus === newStatus) return null;
    if (newStatus === "approved") {
      const content = buildApprovedEmail(record, appUrl);
      return { ...content, reason: "approved" };
    }
    if (newStatus === "rejected") {
      const content = buildRejectedEmail(record);
      return { ...content, reason: "rejected" };
    }
  }

  return null;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const webhookSecret = Deno.env.get("WEBHOOK_SECRET");
  if (webhookSecret) {
    const headerSecret = req.headers.get("x-webhook-secret");
    if (headerSecret !== webhookSecret) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }
  }

  const resendApiKey = Deno.env.get("RESEND_API_KEY");
  const fromEmail = Deno.env.get("RESEND_FROM_EMAIL");
  const appUrl = Deno.env.get("APP_URL") ?? "http://localhost:3000";

  if (!resendApiKey || !fromEmail) {
    return jsonResponse({ error: "Missing RESEND_API_KEY or RESEND_FROM_EMAIL" }, 500);
  }

  let raw: WebhookPayload;
  try {
    raw = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON body" }, 400);
  }

  if (raw.table && raw.table !== "companies") {
    return jsonResponse({ skipped: true, reason: "Not a companies event" });
  }

  const normalized = normalizePayload(raw);
  if (!normalized) {
    return jsonResponse({ error: "Invalid company record in payload" }, 400);
  }

  const emailContent = resolveEmailContent(
    normalized.eventType,
    normalized.record,
    normalized.oldRecord,
    appUrl,
  );

  if (!emailContent) {
    return jsonResponse({ skipped: true, reason: "No email needed for this event" });
  }

  try {
    const result = await sendResendEmail(
      resendApiKey,
      fromEmail,
      normalized.record.email,
      emailContent.subject,
      emailContent.html,
    );

    return jsonResponse({
      sent: true,
      reason: emailContent.reason,
      to: normalized.record.email,
      resendId: (result as { id?: string }).id ?? null,
    });
  } catch (err) {
    console.error("Failed to send email:", err);
    return jsonResponse(
      { error: err instanceof Error ? err.message : "Failed to send email" },
      500,
    );
  }
});
