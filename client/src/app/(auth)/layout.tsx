import Link from "next/link";
import type { ReactNode } from "react";

// Shared frame for the login and register pages.
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 px-6">
      <Link href="/" className="text-3xl font-black tracking-tight">FlashPlay</Link>
      {children}
    </main>
  );
}
