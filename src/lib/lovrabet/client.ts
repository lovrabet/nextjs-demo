// Create a Lovrabet SDK client per signed-in user: each call uses that user's own User AK for permission isolation.
import "server-only";
import { createClient } from "@lovrabet/sdk";
import type { Session } from "@/lib/session";
import { APP_CODE, PRODUCT_MODEL } from "./catalog";

export function createUserClient(session: Session) {
  return createClient({
    appCode: APP_CODE,
    // Allow overriding the runtime domain via env var (local integration / private deployment).
    runtimeDomain: process.env.LOVRABET_RUNTIME_DOMAIN || "https://runtime.lovrabet.com/api/runtime",
    accessKey: session.accessKey,
    // Requests carry the user identity; the platform authorizes based on that user's permissions.
    requiresAuth: true,
    models: [PRODUCT_MODEL],
    options: { debug: false, retryCount: 0, timeout: 30000 },
  });
}
