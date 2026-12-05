"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense } from "react";
import { api } from "@/lib/api";
import { useUser } from "./UserProvider";

const links = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/upload", label: "Upload" },
  { href: "/review", label: "Review" },
];
const linkClass =
  "text-sm text-zinc-600 hover:text-zinc-900 aria-[current=page]:font-medium aria-[current=page]:text-zinc-900";

// Reads the URL to highlight the current page, so it sits inside <Suspense> (Next.js 16 requirement).
function NavLinks() {
  const pathname = usePathname();
  return links.map((link) => (
    <Link key={link.href} href={link.href} aria-current={pathname === link.href ? "page" : undefined} className={linkClass}>
      {link.label}
    </Link>
  ));
}

export function AppHeader() {
  const user = useUser();
  const router = useRouter();

  async function logout() {
    await api("/auth/logout", { method: "POST" }).catch(() => undefined);
    router.replace("/login");
    router.refresh();
  }

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-4">
      <nav aria-label="Main" className="flex items-center gap-5">
        <Link href="/dashboard" className="text-xl font-bold tracking-tight">FlashPlay</Link>
        <Suspense
          fallback={links.map((link) => (
            <Link key={link.href} href={link.href} className={linkClass}>{link.label}</Link>
          ))}
        >
          <NavLinks />
        </Suspense>
      </nav>
      <div className="flex items-center gap-4">
        <span className="min-w-16 text-right text-sm text-zinc-700">{user ? `${user.points} points` : " "}</span>
        <button onClick={logout} className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-100">
          Log out
        </button>
      </div>
    </header>
  );
}
