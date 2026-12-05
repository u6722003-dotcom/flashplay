import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found · FlashPlay" };

// Any URL that matches no page.
export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col justify-center gap-5 px-6">
      <p className="text-xs font-bold uppercase tracking-[0.08em] text-zinc-600">Error 404</p>
      <h1 className="text-4xl font-black tracking-tight">This page does not exist</h1>
      <p className="text-lg text-zinc-700">The link may be old, or the deck or quiz may have been deleted.</p>
      <Link href="/dashboard" className="chunky inline-flex items-center self-start bg-cobalt text-white">Go to your dashboard</Link>
    </main>
  );
}
