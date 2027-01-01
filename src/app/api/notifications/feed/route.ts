import { NextResponse } from "next/server";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { createAdminClient } from "@/lib/supabase/admin";

export interface LiveFeedAlert {
  id: string;
  title: string;
  message: string;
  type: "offer" | "receipt" | "booking" | "appointment" | "order" | "system";
  href: string;
  createdAt: string;
  businessName: string;
  isRead: boolean;
}

export async function GET(request: Request) {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const roleParam = (url.searchParams.get("role") || "").trim().toLowerCase();
  const effectiveRole = roleParam || ctx.roles[0] || "customer";
  const admin = createAdminClient();
  const alerts: LiveFeedAlert[] = [];

  try {
    // 1. Customer portal alerts: offers, digital receipts, loyalty rewards, booking updates
    if (effectiveRole === "customer" || ctx.roles.includes("customer")) {
      const { data: cLinks } = await admin
        .from("customer_business_links")
        .select("id")
        .eq("user_id", ctx.userId)
        .limit(30);

      const linkIds = (cLinks ?? []).map((l) => l.id);

      let notifQuery = admin
        .from("notifications")
        .select(
          "id, title, body, notification_type, is_read, created_at, business_id, businesses(name)"
        )
        .order("created_at", { ascending: false })
        .limit(12);

      if (linkIds.length > 0) {
        notifQuery = notifQuery.or(
          `user_id.eq.${ctx.userId},customer_link_id.in.(${linkIds.join(",")})`
        );
      } else {
        notifQuery = notifQuery.eq("user_id", ctx.userId);
      }

      const { data: notifRows, error: notifErr } = await notifQuery;
      if (!notifErr && notifRows) {
        for (const n of notifRows) {
          const bName =
            (n.businesses as unknown as { name?: string } | null)?.name ??
            "LocalLoop Shop";
          alerts.push({
            id: `cust-notif-${n.id}`,
            title: n.title,
            message: n.body,
            type:
              n.notification_type === "receipt"
                ? "receipt"
                : "offer",
            href: "/customer/notifications",
            createdAt: n.created_at,
            businessName: bName,
            isRead: Boolean(n.is_read),
          });
        }
      }

      // Also show latest customer booking confirmation updates
      const { data: custBookings, error: bookErr } = await admin
        .from("appointments")
        .select(
          "id, booking_kind, status, appointment_date, start_time, item_name, service_name, created_at, business_id, businesses(name)"
        )
        .eq("customer_user_id", ctx.userId)
        .order("created_at", { ascending: false })
        .limit(5);

      if (!bookErr && custBookings) {
        for (const b of custBookings) {
          const bName =
            (b.businesses as unknown as { name?: string } | null)?.name ??
            "LocalLoop Shop";
          const label =
            b.booking_kind === "order"
              ? `Order: ${b.item_name || b.service_name || "Shop Order"}`
              : `Appointment: ${b.service_name || "Service"}`;
          alerts.push({
            id: `cust-book-${b.id}-${b.status}`,
            title: `${label} (${String(b.status).toUpperCase()})`,
            message: `${bName} • ${b.appointment_date}${b.start_time ? ` at ${b.start_time}` : ""}`,
            type: b.booking_kind === "order" ? "order" : "appointment",
            href: "/customer/bookings",
            createdAt: b.created_at,
            businessName: bName,
            isRead: true,
          });
        }
      }
    }

    // 2. Business Owner / Employee live shop alerts: incoming bookings, low/recent orders, completed sales
    if (
      effectiveRole === "business_owner" ||
      effectiveRole === "business_employee" ||
      effectiveRole === "employee"
    ) {
      const targetBizIds =
        effectiveRole === "business_owner"
          ? ctx.ownedBusinesses.map((b) => b.id)
          : ctx.employeeAssignments
              .filter((e) => e.status === "active")
              .map((e) => e.business_id);

      const primaryBizId = targetBizIds[0];
      if (primaryBizId) {
        const { data: incomingBookings, error: inErr } = await admin
          .from("appointments")
          .select(
            "id, booking_kind, customer_name, customer_phone_e164, service_name, item_name, status, appointment_date, start_time, created_at"
          )
          .eq("business_id", primaryBizId)
          .in("status", ["scheduled", "confirmed"])
          .order("created_at", { ascending: false })
          .limit(6);

        if (!inErr && incomingBookings) {
          for (const b of incomingBookings) {
            const isOrder = b.booking_kind === "order";
            alerts.push({
              id: `biz-book-${b.id}-${b.status}`,
              title: isOrder
                ? `New Customer Order from ${b.customer_name}`
                : `Appointment Booked by ${b.customer_name}`,
              message: `${b.item_name || b.service_name} • ${b.appointment_date}${b.start_time ? ` ${b.start_time}` : ""}`,
              type: isOrder ? "order" : "appointment",
              href:
                effectiveRole === "business_employee" || effectiveRole === "employee"
                  ? "/employee/appointments"
                  : "/vendor/appointments",
              createdAt: b.created_at,
              businessName:
                ctx.ownedBusinesses[0]?.name ||
                ctx.employeeAssignments[0]?.business_name ||
                "Your Shop",
              isRead: false,
            });
          }
        }
      }
    }

    // 3. Super Admin live platform alerts: newly registered shops waiting for approval & custom support notes
    if (effectiveRole === "super_admin" && ctx.roles.includes("super_admin")) {
      const { data: pendingShops } = await admin
        .from("businesses")
        .select("id, name, city, created_at")
        .eq("approval_status", "pending")
        .order("created_at", { ascending: false })
        .limit(6);

      for (const s of pendingShops ?? []) {
        alerts.push({
          id: `admin-shop-${s.id}`,
          title: `Shop Approval Needed: ${s.name}`,
          message: `Registered in ${s.city || "India"} — review & approve workspace.`,
          type: "system",
          href: "/admin",
          createdAt: s.created_at,
          businessName: "LocalLoop Admin",
          isRead: false,
        });
      }
    }

    alerts.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    const unique = new Map<string, LiveFeedAlert>();
    for (const a of alerts) {
      if (!unique.has(a.id)) unique.set(a.id, a);
    }

    return NextResponse.json({
      ok: true,
      alerts: Array.from(unique.values()).slice(0, 15),
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        alerts: [],
        error: err instanceof Error ? err.message : "Could not load alerts.",
      },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { notificationId?: string; markAllRead?: boolean } = {};
  try {
    body = (await request.json()) as {
      notificationId?: string;
      markAllRead?: boolean;
    };
  } catch {
    body = {};
  }

  const admin = createAdminClient();
  if (body.markAllRead) {
    await admin
      .from("notifications")
      .update({ is_read: true })
      .eq("user_id", ctx.userId)
      .eq("is_read", false);
  } else if (body.notificationId?.startsWith("cust-notif-")) {
    const realId = body.notificationId.replace("cust-notif-", "");
    await admin
      .from("notifications")
      .update({ is_read: true })
      .eq("id", realId);
  }

  return NextResponse.json({ ok: true });
}
