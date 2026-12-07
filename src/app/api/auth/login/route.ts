// Login endpoint: verifies the account and User AK belong to the same user, then issues an encrypted session cookie.
import { NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin, HttpError, parseJson, toErrorResponse } from "@/lib/http";
import { IDENTITY_DOMAIN } from "@/lib/lovrabet/catalog";
import { createUserClient } from "@/lib/lovrabet/client";
import { sealSession, SESSION_COOKIE, SESSION_TTL_SECONDS } from "@/lib/session";

// The platform SDK requires the Node.js runtime (e.g. crypto).
export const runtime = "nodejs";

const loginSchema = z.object({
  account: z.string().trim().min(1).max(64),
  accessKey: z.string().trim().min(20).max(512),
}).strict();

// User info returned by the identity center (extra fields are allowed through).
const identitySchema = z.object({
  username: z.string().trim().min(1),
  userId: z.union([z.string(), z.number()]),
}).passthrough();

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const input = await parseJson(request, loginSchema);
    // First query the identity center with the submitted AK to confirm it is valid.
    const session = { accessKey: input.accessKey, displayName: input.account };
    const client = createUserClient(session);
    const identity = identitySchema.safeParse(await client.app.loginUserInfo(IDENTITY_DOMAIN));
    if (!identity.success) {
      throw new HttpError(502, "INVALID_UPSTREAM_RESPONSE", "Invalid data format returned by Lovrabet");
    }
    // Double check: the account must match the user behind the AK, preventing login with someone else's account.
    if (identity.data.username !== input.account) {
      throw new HttpError(401, "ACCOUNT_MISMATCH", "Account does not match User AK");
    }

    // Store only the verified username; never return the AK.
    const verifiedSession = { accessKey: input.accessKey, displayName: identity.data.username };
    const response = NextResponse.json({
      user: { username: identity.data.username, credentialMode: "user-ak" },
    });
    response.cookies.set(SESSION_COOKIE, await sealSession(verifiedSession), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: SESSION_TTL_SECONDS,
    });
    return response;
  } catch (error) {
    return toErrorResponse(error);
  }
}
