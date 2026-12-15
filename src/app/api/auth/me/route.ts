import { NextResponse } from "next/server";
import { getCurrentUserContext } from "@/lib/auth/rbac";

export async function GET() {
  const user = await getCurrentUserContext();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json({ user });
}
