import { ApiStatus } from "@/components/ApiStatus";

// Temporary home page for milestone M0: proves the client can reach the API.
export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-4 px-6">
      <h1 className="text-4xl font-bold tracking-tight">FlashPlay</h1>
      <p className="text-lg text-zinc-600">
        Turn your study materials into flashcards and quizzes.
      </p>
      <ApiStatus />
    </main>
  );
}
