// Server-side session lookup: resolves the current signed-in user from the cookie, for Server Components and Route Handlers.
import "server-only";
import { cookies } from "next/headers";
import { HttpError } from "./http";
import {
  openSession,
  SESSION_COOKIE,
  SessionConfigurationError,
  type Session,
} from "./session";

// Read the current session; returns null when the cookie is missing or decryption fails, but rethrows configuration errors.
export async function getCurrentSession(): Promise<Session | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;

  try {
    return await openSession(token);
  } catch (error) {
    if (error instanceof SessionConfigurationError) throw error;
    return null;
  }
}

// Require an authenticated session; throws 401 when there is no valid session.
export async function requireSession(): Promise<Session> {
  const session = await getCurrentSession();
  if (!session) throw new HttpError(401, "UNAUTHENTICATED", "Please sign in first");
  return session;
}
