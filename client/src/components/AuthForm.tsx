"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api, ApiError, type User } from "@/lib/api";

type Mode = "login" | "register";

// Only allow redirects to our own pages (a path like "/dashboard"), never to other sites.
function safeNext(next: string | null): string {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
}

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const isRegister = mode === "register";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    const form = new FormData(event.currentTarget);
    const body = {
      ...(isRegister ? { name: form.get("name") } : {}),
      email: form.get("email"),
      password: form.get("password"),
    };
    try {
      await api<{ user: User }>(`/auth/${mode}`, { method: "POST", body });
      router.replace(safeNext(searchParams.get("next")));
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong");
      setSubmitting(false);
    }
  }

  const inputClass =
    "w-full rounded-md border border-zinc-300 px-3 py-2 text-base outline-none focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/20";

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4" >
      {isRegister && (
        <div className="flex flex-col gap-1">
          <label htmlFor="name" className="text-sm font-medium">Name</label>
          <input id="name" name="name" required maxLength={50} autoComplete="name" className={inputClass} />
        </div>
      )}
      <div className="flex flex-col gap-1">
        <label htmlFor="email" className="text-sm font-medium">E-mail</label>
        <input id="email" name="email" type="email" required autoComplete="email" className={inputClass} />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="password" className="text-sm font-medium">Password</label>
        <input
          id="password"
          name="password"
          type="password"
          required
          minLength={isRegister ? 8 : undefined}
          maxLength={72}
          autoComplete={isRegister ? "new-password" : "current-password"}
          aria-describedby={isRegister ? "password-hint" : undefined}
          className={inputClass}
        />
        {isRegister && (
          <p id="password-hint" className="text-sm text-zinc-600">At least 8 characters.</p>
        )}
      </div>

      {error && (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="rounded-md bg-zinc-900 px-4 py-2 font-medium text-white hover:bg-zinc-700 disabled:opacity-60"
      >
        {submitting ? "Please wait…" : isRegister ? "Create account" : "Log in"}
      </button>

      <p className="text-sm text-zinc-600">
        {isRegister ? "Already have an account? " : "New to FlashPlay? "}
        <Link href={isRegister ? "/login" : "/register"} className="font-medium text-zinc-900 underline">
          {isRegister ? "Log in" : "Create an account"}
        </Link>
      </p>
    </form>
  );
}
