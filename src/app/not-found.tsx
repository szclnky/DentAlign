import Link from "next/link";
export default function NotFound() {
  return <main id="main" className="mx-auto max-w-xl px-4 py-24 text-center"><h1>Page not found</h1><p className="mt-2 text-soft">The link may be old, or the record isn&apos;t yours to view.</p><Link href="/" className="btn btn-primary mt-6">Go to the home page</Link></main>;
}
