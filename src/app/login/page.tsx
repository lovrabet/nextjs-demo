import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import { getCurrentSession } from "@/lib/session.server";

// Login page: users with a valid session go straight to the company overview, skipping re-login.
export default async function LoginPage() {
  if (await getCurrentSession()) redirect("/overview");
  return <LoginForm />;
}
