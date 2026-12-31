import type { Metadata } from "next";
import { changePassword, deleteAccount, updateProfile } from "@/app/actions";
import { PageHead } from "@/components/bits";
import { SignOut } from "@/components/nav";
import { ActionForm, Field, FormDialog, Submit } from "@/components/ui";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Profile" };
export default async function Profile() {
  const user = await requireUser("patient");
  return (
    <div className="mx-auto max-w-2xl space-y-6"><PageHead title="Profile" />
      <section className="panel"><h2 className="mb-4">Your details</h2><ActionForm action={updateProfile} className="space-y-4">
        <Field label="Full name" name="name" defaultValue={user.name} autoComplete="name" /><Field label="Mobile number" name="phone" type="tel" defaultValue={user.phone} autoComplete="tel" />
        <Field label="Email" name="email" defaultValue={user.email} disabled hint="Your email is your sign-in name and can't be changed here." /><Submit>Save details</Submit></ActionForm></section>
      <section className="panel"><h2 className="mb-4">Password</h2><ActionForm action={changePassword} reset className="space-y-4">
        <Field label="Current password" name="current" type="password" autoComplete="current-password" /><Field label="New password" name="password" type="password" autoComplete="new-password" hint="At least 10 characters." /><Submit className="btn-quiet">Change password</Submit></ActionForm></section>
      <section className="panel"><h2 className="mb-1">Account</h2><p className="mb-4 text-soft">Deleting your account cancels upcoming visits and removes your details, notes and chat history. Past visits stay in the clinic&apos;s totals without your name.</p>
        <div className="flex flex-wrap gap-2"><div><SignOut /></div><FormDialog label="Delete your account?" trigger="Delete account" triggerClass="btn btn-danger btn-small" action={deleteAccount} submit="Delete account" busy="Deleting…"><p>This can&apos;t be undone.</p><Field label="Current password" name="current" type="password" autoComplete="current-password" /></FormDialog></div></section>
    </div>
  );
}
