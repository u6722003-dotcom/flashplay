"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { api, ApiError, type User } from "@/lib/api";

type Mode = "login" | "register";

// Only allow redirects to our own pages (a path like "/dashboard"), never to other sites.
function safeNext(next: string | null): string {
  return next && /^\/(?![/\\])/.test(next) ? next : "/dashboard";
}

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = safeNext(searchParams.get("next"));
  const [error, setError] = useState<string | null>(
    searchParams.get("error") === "google" ? "Signing in with Google did not work. Please try again." : null,
  );
  const [google, setGoogle] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const isRegister = mode === "register";

  // The Google button only appears when the server has Google keys.
  useEffect(() => {
    api<{ google: boolean }>("/auth/providers").then((p) => setGoogle(p.google)).catch(() => {});
  }, []);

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
      router.replace(next);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong");
      setSubmitting(false);
    }
  }

  const inputClass =
    "w-full rounded-md border border-zinc-500 bg-white px-3 py-2 text-base outline-none focus:border-cobalt focus:ring-3 focus:ring-cobalt/30";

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
        className="chunky bg-cobalt text-white"
      >
        {submitting ? "Please wait…" : isRegister ? "Create account" : "Log in"}
      </button>

      {google && (
        <>
          <p className="flex items-center gap-3 text-sm text-zinc-600 before:h-px before:flex-1 before:bg-zinc-300 after:h-px after:flex-1 after:bg-zinc-300">or</p>
          {/* A normal link, not fetch: the whole page goes to Google and comes back. */}
          <a href={`/api/auth/google?next=${encodeURIComponent(next)}`} className="chunky inline-flex items-center justify-center gap-3 bg-white">
            <svg aria-hidden="true" viewBox="0 0 48 48" className="size-5">
              <path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.4 13.7 17.7 9.5 24 9.5z" />
              <path fill="#4285F4" d="M47 24.6c0-1.6-.2-3.1-.4-4.6H24v9h12.9c-.6 3-2.3 5.5-4.8 7.2l7.7 6C44.4 38 47 32 47 24.6z" />
              <path fill="#FBBC05" d="M10.5 28.6a14.5 14.5 0 0 1 0-9.2l-8-6.2a24 24 0 0 0 0 21.6l8-6.2z" />
              <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-4.9 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-8 6.2C6.5 42.6 14.6 48 24 48z" />
            </svg>
            Continue with Google
          </a>
        </>
      )}

      <p className="text-sm text-zinc-600">
        {isRegister ? "Already have an account? " : "New to FlashPlay? "}
        <Link href={isRegister ? "/login" : "/register"} className="font-medium text-zinc-900 underline">
          {isRegister ? "Log in" : "Create an account"}
        </Link>
      </p>
    </form>
  );
}
