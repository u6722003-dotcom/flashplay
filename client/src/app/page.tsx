import Link from "next/link";

const steps = [
  { n: "01", title: "Upload", text: "A lecture PDF, slides, Word notes or a text file." },
  { n: "02", title: "Generate", text: "AI writes question-and-answer cards, each tied to the page it came from." },
  { n: "03", title: "Play", text: "Study with flip cards, take quizzes for points, and review what you missed." },
];

// Public home page (playful-color direction, docs/decisions.md).
export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-16 px-6 py-10">
      <header className="flex items-center justify-between">
        <span className="text-2xl font-black tracking-tight">FlashPlay</span>
        <Link href="/login" className="text-sm font-semibold underline underline-offset-4">Log in</Link>
      </header>

      <section className="grid items-center gap-12 md:grid-cols-[7fr_5fr]">
        <div className="flex flex-col gap-6">
          <h1 className="text-[clamp(2.75rem,7vw,5.5rem)] font-black leading-[0.95] tracking-tight">
            Your notes,{" "}
            <span className="inline-block -rotate-2 rounded-lg border-[2.5px] border-ink bg-banana px-2">played</span>{" "}
            as a game.
          </h1>
          <p className="max-w-[46ch] text-lg leading-relaxed text-zinc-800">
            FlashPlay turns your study materials into flashcards and quizzes, so revising feels less like rereading and
            more like playing.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/register" className="chunky inline-flex items-center bg-cobalt text-white">Create a free account</Link>
            <Link href="/login" className="chunky inline-flex items-center bg-paper">Log in</Link>
          </div>
        </div>

        {/* A sample card, as a picture of what the app makes. */}
        <div aria-hidden="true" className="rotate-2 rounded-xl border-[2.5px] border-ink bg-paper p-6 shadow-[6px_6px_0_var(--color-ink)]">
          <p className="text-xs font-bold uppercase tracking-[0.08em] text-zinc-600">Question · page 4</p>
          <p className="mt-4 text-2xl font-semibold leading-snug">Where does the Calvin cycle take place?</p>
          <div className="mt-6 rounded-lg border-2 border-ink bg-banana p-4">
            <p className="text-xs font-bold uppercase tracking-[0.08em]">Answer</p>
            <p className="mt-1 text-lg font-semibold">In the stroma of the chloroplast</p>
          </div>
        </div>
      </section>

      <section aria-labelledby="how-heading" className="flex flex-col gap-6 border-t-2 border-ink pt-10">
        <h2 id="how-heading" className="text-xs font-bold uppercase tracking-[0.08em] text-zinc-700">How it works</h2>
        <ol className="grid gap-8 md:grid-cols-3">
          {steps.map((step) => (
            <li key={step.n} className="flex flex-col gap-2">
              <span className="text-4xl font-black text-cobalt">{step.n}</span>
              <span className="text-xl font-bold">{step.title}</span>
              <span className="text-zinc-700">{step.text}</span>
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}
