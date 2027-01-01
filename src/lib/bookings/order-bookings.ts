import crypto from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

export type OrderBookingStatus =
  | "pending"
  | "confirmed"
  | "ready"
  | "completed"
  | "cancelled";

export interface OrderBookingItem {
  productId?: string | null;
  productName: string;
  variantName?: string | null;
  unit?: string | null;
  qty: number;
  unitPrice: number;
}

export interface CustomerOrderBooking {
  id: string;
  bookingCode: string;
  businessId: string;
  businessName: string;
  categorySlug: string | null;
  customerUserId: string;
  customerName: string;
  customerPhone: string;
  fulfillmentType: "pickup" | "delivery";
  preferredAt: string;
  deliveryAddress: string | null;
  notes: string | null;
  items: OrderBookingItem[];
  totalEstimatedAmount: number;
  status: OrderBookingStatus;
  vendorNote: string | null;
  createdAt: string;
  updatedAt: string;
}

const BOOKINGS_SETTINGS_KEY = "customer_order_bookings";
const MAX_STORED_BOOKINGS = 300;

async function readAllBookings(): Promise<CustomerOrderBooking[]> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("platform_settings")
    .select("value")
    .eq("key", BOOKINGS_SETTINGS_KEY)
    .maybeSingle();

  const raw = (data?.value as { bookings?: unknown } | null)?.bookings;
  if (!Array.isArray(raw)) return [];
  return raw as CustomerOrderBooking[];
}

async function writeAllBookings(bookings: CustomerOrderBooking[]): Promise<void> {
  const admin = createAdminClient();
  const trimmed = bookings.slice(0, MAX_STORED_BOOKINGS);
  await admin.from("platform_settings").upsert(
    {
      key: BOOKINGS_SETTINGS_KEY,
      value: { bookings: trimmed },
      updated_at: new Date().toISOString(),
    },
    { onConflict: "key" }
  );
}

export async function listOrderBookingsForCustomer(
  userId: string,
  phone: string | null
): Promise<CustomerOrderBooking[]> {
  const all = await readAllBookings();
  return all.filter(
    (b) =>
      b.customerUserId === userId ||
      (Boolean(phone) && b.customerPhone === phone)
  );
}

export async function listOrderBookingsForBusiness(
  businessId: string
): Promise<CustomerOrderBooking[]> {
  const all = await readAllBookings();
  return all.filter((b) => b.businessId === businessId);
}

export async function createCustomerOrderBooking(input: {
  businessId: string;
  businessName: string;
  categorySlug: string | null;
  customerUserId: string;
  customerName: string;
  customerPhone: string;
  fulfillmentType: "pickup" | "delivery";
  preferredAt: string;
  deliveryAddress: string | null;
  notes: string | null;
  items: OrderBookingItem[];
}): Promise<CustomerOrderBooking> {
  const nowIso = new Date().toISOString();
  const totalEstimatedAmount = Math.round(
    input.items.reduce(
      (sum, item) => sum + Number(item.qty || 0) * Number(item.unitPrice || 0),
      0
    ) * 100
  ) / 100;

  const booking: CustomerOrderBooking = {
    id: crypto.randomUUID(),
    bookingCode: `ORD-${crypto.randomBytes(2).toString("hex").toUpperCase()}`,
    businessId: input.businessId,
    businessName: input.businessName,
    categorySlug: input.categorySlug,
    customerUserId: input.customerUserId,
    customerName: input.customerName,
    customerPhone: input.customerPhone,
    fulfillmentType: input.fulfillmentType,
    preferredAt: input.preferredAt,
    deliveryAddress: input.deliveryAddress,
    notes: input.notes,
    items: input.items,
    totalEstimatedAmount,
    status: "pending",
    vendorNote: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const existing = await readAllBookings();
  await writeAllBookings([booking, ...existing]);
  return booking;
}

export async function updateOrderBookingStatus(input: {
  bookingId: string;
  businessId?: string;
  customerUserId?: string;
  customerPhone?: string | null;
  status: OrderBookingStatus;
  vendorNote?: string | null;
}): Promise<{ ok: true; booking: CustomerOrderBooking } | { ok: false; error: string; statusCode: number }> {
  const all = await readAllBookings();
  const idx = all.findIndex((b) => b.id === input.bookingId);
  if (idx < 0) {
    return { ok: false, error: "Order booking not found.", statusCode: 404 };
  }

  const target = all[idx];
  if (input.businessId && target.businessId !== input.businessId) {
    return { ok: false, error: "Forbidden", statusCode: 403 };
  }
  if (
    input.customerUserId &&
    target.customerUserId !== input.customerUserId &&
    (!input.customerPhone || target.customerPhone !== input.customerPhone)
  ) {
    return { ok: false, error: "Forbidden", statusCode: 403 };
  }

  const updated: CustomerOrderBooking = {
    ...target,
    status: input.status,
    vendorNote:
      input.vendorNote !== undefined ? input.vendorNote : target.vendorNote,
    updatedAt: new Date().toISOString(),
  };

  all[idx] = updated;
  await writeAllBookings(all);

  // Also record a customer portal notification on shop updates when linked
  if (input.businessId && input.status !== "pending") {
    try {
      const admin = createAdminClient();
      const { data: link } = await admin
        .from("customer_business_links")
        .select("id")
        .eq("business_id", updated.businessId)
        .eq("phone_e164", updated.customerPhone)
        .maybeSingle();

      if (link) {
        await admin.from("notifications").insert({
          business_id: updated.businessId,
          customer_link_id: link.id,
          notification_type: "booking_update",
          title: `Order ${updated.bookingCode} ${updated.status.toUpperCase()}`,
          body: updated.vendorNote
            ? `${updated.businessName}: ${updated.vendorNote}`
            : `Your order booking at ${updated.businessName} is now ${updated.status}.`,
          is_read: false,
        });
      }
    } catch {
      // Non-blocking notification insert
    }
  }

  return { ok: true, booking: updated };
}
