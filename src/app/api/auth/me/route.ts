// Current user endpoint: returns the signed-in username (never the AK); returns user: null when signed out.
import { NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/http";
import { getCurrentSession } from "@/lib/session.server";

export const runtime = "nodejs";

export async function GET() {
  try {
    const session = await getCurrentSession();
    return NextResponse.json({
      user: session
        ? { username: session.displayName, credentialMode: "user-ak" }
        : null,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
