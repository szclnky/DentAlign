import { Logo } from "@/components/bits";
import { MobileNav, NavLinks, SignOut, type NavItem } from "@/components/nav";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireUser("admin");
  const [{ n }] = await (await getDb()).query<{ n: number }>("select count(*)::int as n from appointments where status = 'pending' and starts_at > now()");
  const items: NavItem[] = [
    { href: "/admin", label: "Requests", icon: "LayoutDashboard", count: n }, { href: "/admin/schedule", label: "Schedule", icon: "CalendarDays" }, { href: "/admin/appointments", label: "Appointments", icon: "ClipboardList" },
    { href: "/admin/patients", label: "Patients", icon: "UsersRound" }, { href: "/admin/dentists", label: "Dentists", icon: "Stethoscope" }, { href: "/admin/services", label: "Services", icon: "Wrench" },
    { href: "/admin/knowledge", label: "Knowledge", icon: "BookOpen" }, { href: "/admin/insights", label: "Insights", icon: "ChartColumn" }, { href: "/admin/activity", label: "Activity", icon: "Activity" },
  ];
  return (
    <div className="lg:grid lg:min-h-dvh lg:grid-cols-[15rem_minmax(0,1fr)]">
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-line bg-white px-4 lg:hidden"><Logo href="/admin" /><MobileNav items={items} signedIn /></header>
      <div className="hidden border-r border-line bg-white lg:block"><div className="sticky top-0 flex h-dvh flex-col gap-6 overflow-y-auto p-4"><Logo href="/admin" /><nav aria-label="Admin" className="flex flex-1 flex-col gap-1"><NavLinks items={items} /></nav><SignOut /></div></div>
      <main id="main" className="mx-auto w-full max-w-7xl px-4 py-7 sm:px-6 lg:py-9">{children}</main>
    </div>
  );
}
