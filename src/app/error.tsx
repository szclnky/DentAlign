"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <main id="main" className="mx-auto max-w-xl px-4 py-24 text-center"><h1>This page couldn&apos;t load</h1><p className="mt-2 text-soft">The clinic&apos;s records may be unreachable for a moment. Nothing you saved was lost.</p><button type="button" className="btn btn-primary mt-6" onClick={reset}>Try again</button></main>;
}
