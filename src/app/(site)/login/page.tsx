import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { login } from "@/app/actions";
import { ActionForm, Field, Submit } from "@/components/ui";
import { getUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Sign in" };
export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const user = await getUser();
  if (user) redirect(user.role === "admin" ? "/admin" : "/dashboard");
  const { next } = await searchParams;
  return (
    <div className="mx-auto max-w-md"><h1 className="mb-5">Sign in</h1>
      <div className="panel"><ActionForm action={login} className="space-y-4">
        {typeof next === "string" && <input type="hidden" name="next" value={next} />}
        <Field label="Email" name="email" type="email" autoComplete="email" />
        <Field label="Password" name="password" type="password" autoComplete="current-password" />
        <Submit className="btn-primary w-full" busy="Signing in…">Sign in</Submit>
      </ActionForm></div>
      <p className="mt-4">New here? <Link className="link" href={`/register${typeof next === "string" ? `?next=${encodeURIComponent(next)}` : ""}`}>Create an account</Link></p>
    </div>
  );
}
