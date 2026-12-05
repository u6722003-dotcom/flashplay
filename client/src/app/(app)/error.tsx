"use client"; // error boundaries must be client components

import Link from "next/link";
import { useEffect } from "react";

// Shown instead of an app page when it crashes while rendering (a bug, not an API error:
// those are shown inside the page). The header stays, so the user can still navigate.
export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div role="alert" className="flex flex-col items-start gap-4 rounded-xl border-2 border-red-800 bg-red-50 p-6">
      <h1 className="text-xl font-bold text-red-900">Something went wrong on this page</h1>
      <p className="text-zinc-800">Your data is safe. Try again, or go back to the dashboard.</p>
      <div className="flex flex-wrap gap-3">
        <button onClick={() => retry()} className="chunky bg-cobalt text-white">Try again</button>
        <Link href="/dashboard" className="chunky inline-flex items-center bg-paper">Dashboard</Link>
      </div>
    </div>
  );
}
