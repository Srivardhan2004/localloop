/**
 * Universal Transactional & Campaign Email Helper
 * Supports:
 * 1. MSG91 Email v5 (`MSG91_AUTH_KEY` + `MSG91_EMAIL_FROM` / `MSG91_EMAIL_DOMAIN`)
 * 2. Resend HTTPS API (`RESEND_API_KEY` + optional `EMAIL_FROM` / `RESEND_FROM_EMAIL`)
 * Zero paid SDK bloat — pure Node fetch() compatible with Vercel Edge/Node runtimes.
 */

export interface EmailGatewayStatus {
  msg91EmailConfigured: boolean;
  resendConfigured: boolean;
  anyEmailConfigured: boolean;
  providerLabel: string;
}

export function getEmailGatewayStatus(): EmailGatewayStatus {
  const msg91Key = process.env.MSG91_AUTH_KEY?.trim() ?? "";
  const msg91From = process.env.MSG91_EMAIL_FROM?.trim() ?? "";
  const resendKey = process.env.RESEND_API_KEY?.trim() ?? "";

  const msg91EmailConfigured = Boolean(msg91Key && msg91From);
  const resendConfigured = Boolean(resendKey);
  const anyEmailConfigured = msg91EmailConfigured || resendConfigured;

  const providerLabel = resendConfigured
    ? "Resend HTTPS Email"
    : msg91EmailConfigured
      ? "MSG91 Email v5"
      : "Not configured (add RESEND_API_KEY or MSG91_EMAIL_FROM)";

  return {
    msg91EmailConfigured,
    resendConfigured,
    anyEmailConfigured,
    providerLabel,
  };
}

export function escapeHtml(input: string): string {
  return input
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export async function sendTransactionalEmail(params: {
  to: string;
  toName?: string;
  subject: string;
  text: string;
  html: string;
  fromName?: string;
}): Promise<{ ok: boolean; provider: "msg91" | "resend" | "none"; note: string }> {
  const to = params.to.trim().toLowerCase();
  if (!to || !to.includes("@")) {
    return { ok: false, provider: "none", note: "Invalid email address." };
  }

  const fromName = params.fromName?.trim() || "LocalLoop";
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const resendFrom =
    process.env.EMAIL_FROM?.trim() ||
    process.env.RESEND_FROM_EMAIL?.trim() ||
    "LocalLoop <onboarding@resend.dev>";

  // Try MSG91 Email v5 first if configured with domain/from
  const msg91Key = process.env.MSG91_AUTH_KEY?.trim();
  const msg91From = process.env.MSG91_EMAIL_FROM?.trim();
  const msg91Domain =
    process.env.MSG91_EMAIL_DOMAIN?.trim() ||
    (msg91From?.includes("@") ? msg91From.split("@")[1] : "");

  if (msg91Key && msg91From && msg91Domain) {
    try {
      const templateId = process.env.MSG91_EMAIL_GENERIC_TEMPLATE_ID?.trim();
      const bodyPayload: Record<string, unknown> = {
        recipients: [
          {
            to: [{ email: to, name: params.toName || "Customer" }],
            variables: {
              subject: params.subject,
              message: params.text,
              body: params.text,
              business_name: fromName,
            },
          },
        ],
        from: { email: msg91From, name: fromName },
        domain: msg91Domain,
        subject: params.subject,
      };

      if (templateId) {
        bodyPayload.template_id = templateId;
      } else {
        bodyPayload.body = {
          type: "text/html",
          data: params.html,
        };
      }

      const res = await fetch("https://control.msg91.com/api/v5/email/send", {
        method: "POST",
        headers: {
          authkey: msg91Key,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(bodyPayload),
        signal: AbortSignal.timeout(7000),
      });

      if (res.ok) {
        return {
          ok: true,
          provider: "msg91",
          note: `Email delivered to ${to} via MSG91`,
        };
      }
    } catch {
      // Fall through to Resend if available
    }
  }

  // Try Resend HTTPS API (free tier 3,000 emails/month)
  if (resendKey) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: resendFrom,
          to: [to],
          subject: params.subject,
          text: params.text,
          html: params.html,
        }),
        signal: AbortSignal.timeout(7000),
      });

      if (res.ok) {
        return {
          ok: true,
          provider: "resend",
          note: `Email delivered to ${to} via Resend`,
        };
      }
      const errJson = (await res.json().catch(() => ({}))) as {
        message?: string;
      };
      return {
        ok: false,
        provider: "resend",
        note: errJson.message || `Resend returned HTTP ${res.status}`,
      };
    } catch {
      return {
        ok: false,
        provider: "resend",
        note: "Resend email request failed.",
      };
    }
  }

  return {
    ok: false,
    provider: "none",
    note: "Email gateway not configured (add RESEND_API_KEY or MSG91_EMAIL_FROM in Vercel).",
  };
}

export function buildWelcomingReceiptEmailHtml(params: {
  businessName: string;
  customerName: string;
  billNumber: string;
  totalAmount: number;
  discountAmount: number;
  paymentMethod: string;
  itemsSummary: string;
  receiptUrl: string;
  customMessage?: string;
  loyaltyText?: string;
}): string {
  const customNoteHtml = params.customMessage?.trim()
    ? `<div style="margin:14px 0;padding:12px 14px;border-radius:10px;background:#fff7ed;border:1px solid #fdba74;color:#9a3412;font-size:13px;"><strong>Special Note from ${escapeHtml(params.businessName)}:</strong><br/>${escapeHtml(params.customMessage.trim())}</div>`
    : "";

  const loyaltyHtml = params.loyaltyText?.trim()
    ? `<p style="margin:10px 0;padding:10px 12px;border-radius:8px;background:#eef2ff;color:#3730a3;font-size:13px;">★ ${escapeHtml(params.loyaltyText.trim())}</p>`
    : "";

  return `<!doctype html>
<html>
  <body style="font-family:Inter,Segoe UI,Arial,sans-serif;background:#f8fafc;color:#0f172a;margin:0;padding:24px;">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:24px;">
      <div style="border-bottom:1px solid #e2e8f0;padding-bottom:14px;margin-bottom:14px;">
        <p style="margin:0;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.12em;color:#2563eb;">LocalLoop Official Digital Receipt</p>
        <h2 style="margin:6px 0 2px;font-size:20px;">Thank you for visiting ${escapeHtml(params.businessName)}!</h2>
        <p style="margin:0;font-size:13px;color:#475569;">Bill #${escapeHtml(params.billNumber)} · Paid via ${escapeHtml(params.paymentMethod.toUpperCase())}</p>
      </div>
      <p style="font-size:14px;margin:0 0 10px;">Hello <strong>${escapeHtml(params.customerName || "Valued Customer")}</strong>,</p>
      <p style="font-size:13px;color:#334155;margin:0 0 12px;">We truly appreciate your purchase. Here is your summary:</p>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px 14px;font-size:13px;">
        <p style="margin:0 0 6px;"><strong>Items:</strong> ${escapeHtml(params.itemsSummary || "Store purchase")}</p>
        ${params.discountAmount > 0 ? `<p style="margin:0 0 6px;color:#059669;"><strong>Your Savings:</strong> ₹${params.discountAmount.toFixed(2)}</p>` : ""}
        <p style="margin:0;font-size:16px;font-weight:700;">Total Paid: ₹${params.totalAmount.toFixed(2)}</p>
      </div>
      ${loyaltyHtml}
      ${customNoteHtml}
      <div style="margin-top:18px;text-align:center;">
        <a href="${escapeHtml(params.receiptUrl)}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;font-weight:600;font-size:13px;padding:11px 22px;border-radius:10px;">View & Print Full Invoice</a>
      </div>
      <p style="margin:18px 0 0;font-size:11px;color:#64748b;text-align:center;">Powered by LocalLoop · Digital Receipts & Loyalty Rewards</p>
    </div>
  </body>
</html>`;
}
