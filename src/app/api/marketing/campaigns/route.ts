import { NextResponse } from "next/server";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { hasRequiredRole } from "@/lib/auth/roles";
import {
  CAMPAIGN_TEMPLATES,
  DAILY_CAMPAIGN_MESSAGE_LIMIT,
  mapCampaignNotificationType,
  planCampaignDispatch,
  renderCampaignMessage,
  type CampaignAudienceCandidate,
} from "@/lib/marketing/engine";
import {
  dispatchMsg91EmailCampaign,
  dispatchMsg91SmsCampaign,
  dispatchMsg91WhatsAppCampaign,
  getMsg91Status,
} from "@/lib/messaging/msg91";
import { createAdminClient } from "@/lib/supabase/admin";
import { createCampaignSchema } from "@/lib/validators/phase9";

async function getOwnerContext() {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return { ok: false as const, status: 401, error: "Unauthorized" };
  }
  if (!hasRequiredRole(ctx.roles, "business_owner")) {
    return {
      ok: false as const,
      status: 403,
      error: "Only business owners can manage marketing campaigns.",
    };
  }
  const biz = ctx.ownedBusinesses[0];
  if (!biz) {
    return { ok: false as const, status: 404, error: "Business not found." };
  }
  return {
    ok: true as const,
    userId: ctx.userId,
    businessId: biz.id,
    businessName: biz.name,
  };
}

function getTodayStartIso(): string {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return d.toISOString();
}

export async function GET() {
  const auth = await getOwnerContext();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const admin = createAdminClient();
  const todayStart = getTodayStartIso();

  const [campaignsRes, logsRes, linksRes, couponsRes, todayLogsRes] =
    await Promise.all([
      admin
        .from("marketing_campaigns")
        .select("*")
        .eq("business_id", auth.businessId)
        .order("created_at", { ascending: false })
        .limit(40),
      admin
        .from("message_logs")
        .select("*")
        .eq("business_id", auth.businessId)
        .order("sent_at", { ascending: false })
        .limit(80),
      admin
        .from("customer_business_links")
        .select(
          "id, customer_user_id, full_name, phone_e164, email, birthday, total_visits, total_spent, first_visit_at, last_visit_at, marketing_consent, whatsapp_consent, sms_consent, email_consent"
        )
        .eq("business_id", auth.businessId),
      admin
        .from("coupons")
        .select("id, code, title, discount_type, discount_value, is_active")
        .eq("business_id", auth.businessId)
        .eq("is_active", true)
        .order("created_at", { ascending: false }),
      admin
        .from("message_logs")
        .select("id", { count: "exact", head: true })
        .eq("business_id", auth.businessId)
        .in("delivery_status", ["delivered", "simulated_external", "queued"])
        .gte("sent_at", todayStart),
    ]);

  if (campaignsRes.error) {
    return NextResponse.json(
      {
        error:
          "Marketing tables are not ready yet. Run 0009_phase9_marketing_notifications.sql in Supabase SQL Editor.",
        migrationMissing: true,
      },
      { status: 503 }
    );
  }

  const links = (linksRes.data ?? []).map((l) => ({
    ...l,
    total_spent: Number(l.total_spent) || 0,
  }));

  return NextResponse.json({
    businessName: auth.businessName,
    campaigns: campaignsRes.data ?? [],
    logs: logsRes.data ?? [],
    coupons: couponsRes.data ?? [],
    templates: CAMPAIGN_TEMPLATES,
    usage: {
      usedToday: todayLogsRes.count ?? 0,
      dailyLimit: DAILY_CAMPAIGN_MESSAGE_LIMIT,
    },
    audienceStats: {
      totalCustomers: links.length,
      marketingOptIn: links.filter((l) => l.marketing_consent).length,
      whatsappOptIn: links.filter(
        (l) => l.marketing_consent && l.whatsapp_consent
      ).length,
      smsOptIn: links.filter((l) => l.marketing_consent && l.sms_consent)
        .length,
      emailOptIn: links.filter(
        (l) => l.marketing_consent && l.email_consent && Boolean(l.email)
      ).length,
    },
    msg91Status: getMsg91Status(),
  });
}

export async function POST(request: Request) {
  const auth = await getOwnerContext();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = createCampaignSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid campaign payload." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const admin = createAdminClient();
  const todayStart = getTodayStartIso();

  let resolvedCouponId: string | null = d.couponId ?? null;
  let resolvedCouponCode: string | null = d.couponCode?.toUpperCase() || null;

  if (resolvedCouponId) {
    const { data: coupon } = await admin
      .from("coupons")
      .select("id, code")
      .eq("id", resolvedCouponId)
      .eq("business_id", auth.businessId)
      .maybeSingle();
    if (coupon) {
      resolvedCouponId = coupon.id;
      resolvedCouponCode = coupon.code;
    } else {
      resolvedCouponId = null;
    }
  }

  const [{ data: linkRows, error: linkErr }, { count: usedToday }] =
    await Promise.all([
      admin
        .from("customer_business_links")
        .select(
          "id, customer_user_id, full_name, phone_e164, email, birthday, total_visits, total_spent, first_visit_at, last_visit_at, marketing_consent, whatsapp_consent, sms_consent, email_consent"
        )
        .eq("business_id", auth.businessId),
      admin
        .from("message_logs")
        .select("id", { count: "exact", head: true })
        .eq("business_id", auth.businessId)
        .in("delivery_status", ["delivered", "simulated_external", "queued"])
        .gte("sent_at", todayStart),
    ]);

  if (linkErr) {
    return NextResponse.json(
      { error: "Failed to load customer audience." },
      { status: 500 }
    );
  }

  const candidates: CampaignAudienceCandidate[] = (linkRows ?? []).map((l) => ({
    ...l,
    total_spent: Number(l.total_spent) || 0,
  }));

  const dispatchPlan = planCampaignDispatch({
    candidates,
    segment: d.targetSegment,
    channel: d.channel,
    usedMessagesToday: usedToday ?? 0,
  });

  if (dispatchPlan.eligibleRecipients.length === 0) {
    return NextResponse.json(
      {
        error: `No consented customers matched segment "${d.targetSegment}" for ${d.channel.toUpperCase()} (${dispatchPlan.skippedNoConsent.length} matched the segment but have not opted in).`,
      },
      { status: 400 }
    );
  }

  if (dispatchPlan.quotaExceeded) {
    return NextResponse.json(
      {
        error: `Daily message limit reached. ${dispatchPlan.eligibleRecipients.length} recipients selected, but only ${dispatchPlan.remainingQuota} messages remain in today's ${DAILY_CAMPAIGN_MESSAGE_LIMIT}-message quota.`,
      },
      { status: 429 }
    );
  }

  const nowIso = new Date().toISOString();
  const { data: campaign, error: campErr } = await admin
    .from("marketing_campaigns")
    .insert({
      business_id: auth.businessId,
      title: d.title,
      campaign_type: d.campaignType,
      channel: d.channel,
      target_segment: d.targetSegment,
      coupon_id: resolvedCouponId,
      coupon_code: resolvedCouponCode,
      template_key: d.templateKey ?? null,
      message_body: d.messageBody,
      status: "sent",
      eligible_count: dispatchPlan.eligibleRecipients.length,
      sent_count: dispatchPlan.eligibleRecipients.length,
      skipped_no_consent_count: dispatchPlan.skippedNoConsent.length,
      created_by: auth.userId,
      sent_at: nowIso,
    })
    .select("*")
    .single();

  if (campErr || !campaign) {
    return NextResponse.json(
      { error: campErr?.message ?? "Failed to create marketing campaign." },
      { status: 500 }
    );
  }

  const renderedRecipients = dispatchPlan.eligibleRecipients.map((recipient) => ({
    recipient,
    rendered: renderCampaignMessage(d.messageBody, {
      customerName: recipient.full_name,
      businessName: auth.businessName,
      couponCode: resolvedCouponCode,
    }),
  }));

  let deliveryStatus: "delivered" | "simulated_external" = "delivered";
  let providerNote = "Delivered to LocalLoop Customer Inbox";

  if (d.channel === "sms") {
    const smsResult = await dispatchMsg91SmsCampaign({
      recipients: renderedRecipients.map(({ recipient, rendered }) => ({
        full_name: recipient.full_name,
        phone_e164: recipient.phone_e164,
        email: recipient.email,
        renderedMessage: rendered,
      })),
      businessName: auth.businessName,
      title: d.title,
      couponCode: resolvedCouponCode,
    });
    deliveryStatus = smsResult.dispatched ? "delivered" : "simulated_external";
    providerNote = smsResult.statusNote;
  } else if (d.channel === "whatsapp") {
    const waResult = await dispatchMsg91WhatsAppCampaign({
      businessId: auth.businessId,
      recipients: renderedRecipients.map(({ recipient, rendered }) => ({
        full_name: recipient.full_name,
        phone_e164: recipient.phone_e164,
        email: recipient.email,
        renderedMessage: rendered,
      })),
      businessName: auth.businessName,
      title: d.title,
      couponCode: resolvedCouponCode,
    });
    deliveryStatus = waResult.dispatched ? "delivered" : "simulated_external";
    providerNote = waResult.statusNote;
  } else if (d.channel === "email") {
    const emailResult = await dispatchMsg91EmailCampaign({
      recipients: renderedRecipients.map(({ recipient, rendered }) => ({
        full_name: recipient.full_name,
        phone_e164: recipient.phone_e164,
        email: recipient.email,
        renderedMessage: rendered,
      })),
      businessName: auth.businessName,
      title: d.title,
      couponCode: resolvedCouponCode,
    });
    deliveryStatus = emailResult.dispatched ? "delivered" : "simulated_external";
    providerNote = emailResult.statusNote;
  } else if (d.channel === "all") {
    const smsRecipients = renderedRecipients
      .filter(({ recipient }) => recipient.sms_consent)
      .map(({ recipient, rendered }) => ({
        full_name: recipient.full_name,
        phone_e164: recipient.phone_e164,
        email: recipient.email,
        renderedMessage: rendered,
      }));
    const waRecipients = renderedRecipients
      .filter(({ recipient }) => recipient.whatsapp_consent)
      .map(({ recipient, rendered }) => ({
        full_name: recipient.full_name,
        phone_e164: recipient.phone_e164,
        email: recipient.email,
        renderedMessage: rendered,
      }));
    const emailRecipients = renderedRecipients
      .filter(({ recipient }) => recipient.email_consent && recipient.email?.includes("@"))
      .map(({ recipient, rendered }) => ({
        full_name: recipient.full_name,
        phone_e164: recipient.phone_e164,
        email: recipient.email,
        renderedMessage: rendered,
      }));

    const [smsResult, waResult, emailResult] = await Promise.all([
      smsRecipients.length > 0
        ? dispatchMsg91SmsCampaign({
            recipients: smsRecipients,
            businessName: auth.businessName,
            title: d.title,
            couponCode: resolvedCouponCode,
          })
        : Promise.resolve({ dispatched: false, statusNote: "No SMS recipients" }),
      waRecipients.length > 0
        ? dispatchMsg91WhatsAppCampaign({
            businessId: auth.businessId,
            recipients: waRecipients,
            businessName: auth.businessName,
            title: d.title,
            couponCode: resolvedCouponCode,
          })
        : Promise.resolve({ dispatched: false, statusNote: "No WhatsApp recipients" }),
      emailRecipients.length > 0
        ? dispatchMsg91EmailCampaign({
            recipients: emailRecipients,
            businessName: auth.businessName,
            title: d.title,
            couponCode: resolvedCouponCode,
          })
        : Promise.resolve({ dispatched: false, statusNote: "No Email recipients" }),
    ]);

    deliveryStatus =
      smsResult.dispatched || waResult.dispatched || emailResult.dispatched
        ? "delivered"
        : "simulated_external";
    providerNote = [
      "App Screen Popup Sent",
      `WA: ${waResult.statusNote}`,
      `SMS: ${smsResult.statusNote}`,
      `Email: ${emailResult.statusNote}`,
    ].join(" · ");
  }

  const notifType = mapCampaignNotificationType(d.campaignType);

  const messageLogRows = renderedRecipients.map(({ recipient, rendered }) => ({
    business_id: auth.businessId,
    campaign_id: campaign.id,
    customer_link_id: recipient.id,
    customer_name: recipient.full_name,
    phone_e164: recipient.phone_e164,
    email: recipient.email,
    channel: d.channel,
    delivery_status: deliveryStatus,
    provider_note: providerNote,
    rendered_message: rendered,
    sent_at: nowIso,
  }));

  const notificationRows = renderedRecipients.map(({ recipient, rendered }) => ({
    business_id: auth.businessId,
    customer_link_id: recipient.id,
    customer_user_id: recipient.customer_user_id,
    campaign_id: campaign.id,
    notification_type: notifType,
    title: d.title,
    body: rendered,
    coupon_code: resolvedCouponCode,
  }));

  const [logInsertRes, notifInsertRes] = await Promise.all([
    admin.from("message_logs").insert(messageLogRows),
    admin.from("notifications").insert(notificationRows),
  ]);

  if (logInsertRes.error || notifInsertRes.error) {
    return NextResponse.json(
      {
        error:
          logInsertRes.error?.message ||
          notifInsertRes.error?.message ||
          "Campaign saved, but failed to write delivery logs.",
      },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      campaign,
      sentCount: dispatchPlan.eligibleRecipients.length,
      skippedNoConsentCount: dispatchPlan.skippedNoConsent.length,
      providerNote,
    },
    { status: 201 }
  );
}
