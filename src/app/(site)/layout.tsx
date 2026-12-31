import Link from "next/link";
import { Logo } from "@/components/bits";
import { MobileNav, NavLinks, type NavItem } from "@/components/nav";
import { getUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser();
  const items: NavItem[] = [];
  if (user?.role === "patient") {
    const [{ n }] = await (await getDb()).query<{ n: number }>("select count(*)::int as n from notifications where user_id = $1 and read_at is null", [user.id]);
    items.push({ href: "/dashboard", label: "My visits", icon: "LayoutDashboard" }, { href: "/book", label: "Book", icon: "CalendarPlus" }, { href: "/assistant", label: "Assistant", icon: "MessageCircle" },
      { href: "/notifications", label: "Notifications", icon: "Bell", count: n }, { href: "/profile", label: "Profile", icon: "UserRound" });
  } else {
    if (user) items.push({ href: "/admin", label: "Admin", icon: "LayoutDashboard" });
    items.push({ href: "/assistant", label: "Assistant", icon: "MessageCircle" });
  }
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b border-line bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Logo href={user ? (user.role === "admin" ? "/admin" : "/dashboard") : "/"} />
          <nav aria-label="Main" className="hidden items-center gap-1 lg:flex"><NavLinks items={items} />{!user && <><Link href="/login" className="nav-link">Sign in</Link><Link href="/register" className="btn btn-primary ml-2">Create account</Link></>}</nav>
          <div className="lg:hidden"><MobileNav items={items} signedIn={!!user} /></div>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">{children}</main>
      <footer className="border-t border-line"><div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-x-6 gap-y-1 px-4 py-5 text-[0.9375rem] text-soft sm:px-6"><p>For a dental emergency, call 911 or go to the nearest emergency room.</p><Link href="/privacy" className="link">Privacy</Link></div></footer>
    </div>
  );
}
