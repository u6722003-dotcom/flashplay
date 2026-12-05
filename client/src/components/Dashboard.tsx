"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, ApiError, type User } from "@/lib/api";

// Placeholder dashboard for M1: proves the user is logged in. Decks and stats come in M3-M6.
export function Dashboard() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ user: User }>("/auth/me")
      .then(({ user }) => setUser(user))
      .catch((err) => {
        // Cookie expired or invalid: back to the login page.
        if (err instanceof ApiError && err.status === 401) router.replace("/login?next=/dashboard");
        else setError(err instanceof ApiError ? err.message : "Could not load your account");
      });
  }, [router]);

  async function logout() {
    await api("/auth/logout", { method: "POST" }).catch(() => undefined);
    router.replace("/login");
    router.refresh();
  }

  if (error) return <p role="alert" className="text-red-800">{error}</p>;
  if (!user) return <p className="text-zinc-600">Loading…</p>;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex items-center justify-between">
        <span className="text-xl font-bold tracking-tight">FlashPlay</span>
        <div className="flex items-center gap-4">
          <span className="text-sm text-zinc-700">{user.points} points</span>
          <button onClick={logout} className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-100">
            Log out
          </button>
        </div>
      </header>
      <section>
        <h1 className="text-2xl font-semibold">Welcome, {user.name}</h1>
        <p className="mt-2 text-zinc-600">Your decks will appear here once you upload a document.</p>
      </section>
    </div>
  );
}
