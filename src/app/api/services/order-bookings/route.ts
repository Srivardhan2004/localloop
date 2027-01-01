import { NextResponse } from "next/server";
import {
  listOrderBookingsForBusiness,
  updateOrderBookingStatus,
} from "@/lib/bookings/order-bookings";
import { getServiceActorContext } from "@/lib/services/access";
import { vendorOrderBookingUpdateSchema } from "@/lib/validators/bookings";

export async function GET() {
  const access = await getServiceActorContext();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  if (!access.actor.canManageAppointments && !access.actor.canBill) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const orderBookings = await listOrderBookingsForBusiness(
    access.actor.businessId
  );
  return NextResponse.json({ orderBookings });
}

export async function PATCH(request: Request) {
  const access = await getServiceActorContext();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  if (!access.actor.canManageAppointments && !access.actor.canBill) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = vendorOrderBookingUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid order update." },
      { status: 400 }
    );
  }

  const res = await updateOrderBookingStatus({
    bookingId: parsed.data.bookingId,
    businessId: access.actor.businessId,
    status: parsed.data.status,
    vendorNote: parsed.data.vendorNote,
  });

  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.statusCode });
  }

  return NextResponse.json({ ok: true, orderBooking: res.booking });
}
