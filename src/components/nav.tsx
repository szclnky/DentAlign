"use client";
import { Activity, Bell, BookOpen, CalendarDays, CalendarPlus, ChartColumn, ClipboardList, LayoutDashboard, LogOut, Menu, MessageCircle, Stethoscope, UserRound, UsersRound, Wrench } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { logout } from "@/app/actions";
import { ActionButton, Dialog } from "./ui";

const ICONS = { Activity, Bell, BookOpen, CalendarDays, CalendarPlus, ChartColumn, ClipboardList, LayoutDashboard, MessageCircle, Stethoscope, UserRound, UsersRound, Wrench };
export type NavItem = { href: string; label: string; icon: keyof typeof ICONS; count?: number };

export function NavLinks({ items, onNavigate }: { items: NavItem[]; onNavigate?: () => void }) {
  const path = usePathname();
  return items.map(({ href, label, icon, count }) => {
    const Icon = ICONS[icon];
    return (
      <Link key={href} href={href} onClick={onNavigate} aria-current={path === href ? "page" : undefined} className="nav-link">
        <Icon className="size-5 shrink-0" aria-hidden />{label}
        {!!count && <span className="rounded-full bg-petrol px-1.5 text-sm text-white">{count}<span className="sr-only"> new</span></span>}
      </Link>
    );
  });
}
export const SignOut = () => <ActionButton action={logout} className="btn-quiet btn-small w-full" busy="Signing out…"><LogOut className="size-4" aria-hidden />Sign out</ActionButton>;

export function MobileNav({ items, signedIn }: { items: NavItem[]; signedIn: boolean }) {
  return (
    <Dialog kind="drawer" label="Menu" triggerLabel="Open menu" triggerClass="grid size-11 place-items-center rounded-lg hover:bg-mist" trigger={<Menu className="size-6" aria-hidden />}>
      {(close) => (
        <nav aria-label="Main" className="flex flex-col gap-1"><NavLinks items={items} onNavigate={close} />
          <div className="mt-4 grid gap-2">{signedIn ? <SignOut /> : <><Link href="/register" onClick={close} className="btn btn-primary">Create account</Link><Link href="/login" onClick={close} className="btn btn-quiet">Sign in</Link></>}</div>
        </nav>
      )}
    </Dialog>
  );
}
