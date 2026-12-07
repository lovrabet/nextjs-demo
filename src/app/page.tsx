import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/session.server";

// Root entry: redirect to the company overview when signed in, otherwise to the login page.
export default async function HomePage() {
  redirect(await getCurrentSession() ? "/overview" : "/login");
}
