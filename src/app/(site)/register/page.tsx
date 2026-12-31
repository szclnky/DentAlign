import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { register } from "@/app/actions";
import { ActionForm, Field, FieldError, Submit } from "@/components/ui";
import { getUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Create account" };
export default async function Register({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (await getUser()) redirect("/dashboard");
  const { next } = await searchParams;
  return (
    <div className="mx-auto max-w-md"><h1 className="mb-5">Create your account</h1>
      <div className="panel"><ActionForm action={register} className="space-y-4">
        {typeof next === "string" && <input type="hidden" name="next" value={next} />}
        <Field label="Full name" name="name" autoComplete="name" />
        <Field label="Email" name="email" type="email" autoComplete="email" />
        <Field label="Mobile number" name="phone" type="tel" autoComplete="tel" hint="The clinic may call you about your visit." />
        <Field label="Password" name="password" type="password" autoComplete="new-password" hint="At least 10 characters." />
        <div><label className="flex items-start gap-3"><input type="checkbox" name="consent" className="mt-1 size-5 shrink-0 accent-petrol" /><span>I agree that the clinic may store my details to manage my visits, as described in the <Link href="/privacy" className="link">privacy notice</Link>.</span></label><FieldError name="consent" /></div>
        <Submit className="btn-primary w-full" busy="Creating account…">Create account</Submit>
      </ActionForm></div>
      <p className="mt-4">Already have an account? <Link className="link" href="/login">Sign in</Link></p>
    </div>
  );
}
