import Link from "next/link";

// Shared page states, so every page looks and behaves the same while loading or failing.

// role="status": screen readers announce it politely; the pulse is skipped for users who
// prefer reduced motion.
export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <div role="status" className="flex items-center gap-3 py-6 text-zinc-700">
      <span aria-hidden="true" className="size-3 animate-pulse rounded-full bg-cobalt motion-reduce:animate-none" />
      {label}
    </div>
  );
}

// A page that could not load: the reason, and a way out.
export function PageError({ message }: { message: string }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 rounded-xl border-2 border-red-800 bg-red-50 p-5">
      <p className="font-semibold text-red-900">{message}</p>
      <Link href="/dashboard" className="text-sm font-medium underline underline-offset-4">Back to dashboard</Link>
    </div>
  );
}
