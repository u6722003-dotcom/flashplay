import Link from "next/link";
import { ApiStatus } from "@/components/ApiStatus";

// Temporary home page; the real landing page comes with the visual design (M7).
export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-6 px-6">
      <h1 className="text-4xl font-bold tracking-tight">FlashPlay</h1>
      <p className="text-lg text-zinc-600">Turn your study materials into flashcards and quizzes.</p>
      <div className="flex gap-3">
        <Link href="/register" className="rounded-md bg-zinc-900 px-4 py-2 font-medium text-white hover:bg-zinc-700">
          Create account
        </Link>
        <Link href="/login" className="rounded-md border border-zinc-300 px-4 py-2 font-medium hover:bg-zinc-100">
          Log in
        </Link>
      </div>
      <ApiStatus />
    </main>
  );
}
