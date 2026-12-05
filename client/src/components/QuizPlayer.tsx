"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError, type AnswerFeedback, type Card, type Deck, type QuizResult, type QuizStart } from "@/lib/api";
import { useRefreshUser } from "./UserProvider";

const LETTERS = ["A", "B", "C", "D"];

// /decks/[id]/quiz: start screen, then one multiple-choice question at a time.
// The server checks every answer; this page only shows what the server says.
export function QuizPlayer() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const refreshUser = useRefreshUser();
  const [deck, setDeck] = useState<Deck | null>(null);
  const [cardCount, setCardCount] = useState(0);
  const [quiz, setQuiz] = useState<QuizStart | null>(null);
  const [position, setPosition] = useState(0);
  const [chosen, setChosen] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<AnswerFeedback | null>(null);
  const [points, setPoints] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shownAt = useRef(0); // when the current question appeared, for timeMs
  const headingRef = useRef<HTMLHeadingElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    api<{ deck: Deck; cards: Card[] }>(`/decks/${id}`)
      .then((data) => {
        setDeck(data.deck);
        setCardCount(data.cards.length);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load the deck"));
  }, [id]);

  const question = quiz?.questions[position];
  const isLast = quiz !== null && position === quiz.questions.length - 1;

  // A new question: start its timer and move focus to it (for keyboard and screen readers).
  useEffect(() => {
    if (!question) return;
    shownAt.current = Date.now();
    headingRef.current?.focus();
  }, [question]);

  // After answering, focus "Next" so Enter continues.
  useEffect(() => {
    if (feedback) nextRef.current?.focus();
  }, [feedback]);

  async function start(count: number) {
    setBusy(true);
    setError(null);
    try {
      setQuiz(await api<QuizStart>(`/decks/${id}/quizzes`, { method: "POST", body: { count } }));
      setPosition(0);
      setPoints(0);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not start the quiz");
    } finally {
      setBusy(false);
    }
  }

  const choose = useCallback(
    async (index: number) => {
      if (!quiz || !question || feedback || busy) return;
      setBusy(true);
      setChosen(index);
      try {
        const result = await api<AnswerFeedback>(`/quizzes/${quiz.attemptId}/answers`, {
          method: "POST",
          body: { cardId: question.cardId, chosenIndex: index, timeMs: Date.now() - shownAt.current },
        });
        setFeedback(result);
        setPoints((p) => p + result.points);
      } catch (err) {
        setChosen(null);
        setError(err instanceof ApiError ? err.message : "Your answer could not be sent. Try again.");
      } finally {
        setBusy(false);
      }
    },
    [quiz, question, feedback, busy],
  );

  async function next() {
    if (!quiz) return;
    if (!isLast) {
      setPosition((p) => p + 1);
      setChosen(null);
      setFeedback(null);
      setError(null);
      return;
    }
    setBusy(true);
    try {
      const result = await api<QuizResult>(`/quizzes/${quiz.attemptId}/finish`, { method: "POST" });
      await refreshUser().catch(() => {}); // header points; the results page works either way
      router.push(`/quizzes/${result.attemptId}`);
    } catch (err) {
      setBusy(false);
      setError(err instanceof ApiError ? err.message : "Could not finish the quiz. Try again.");
    }
  }

  // Keys 1-4 (or A-D) pick an option.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.target as HTMLElement).closest("input, textarea, select")) return;
      const index = "1234".indexOf(event.key) >= 0 ? "1234".indexOf(event.key) : "abcd".indexOf(event.key.toLowerCase());
      if (index >= 0 && event.key.length === 1) choose(index);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [choose]);

  if (error && !deck) return <p role="alert" className="text-red-800">{error}</p>;
  if (!deck) return <p className="text-zinc-600">Loading…</p>;

  // Start screen
  if (!quiz || !question) {
    const options = [5, 10, 20].filter((n) => n < cardCount);
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
        <header>
          <p className="text-xs font-bold uppercase tracking-[0.08em] text-zinc-600">Quiz</p>
          <h1 className="text-2xl font-bold">{deck.title}</h1>
        </header>
        {cardCount < 4 ? (
          <p className="text-zinc-700">
            A quiz needs at least 4 cards; this deck has {cardCount}.{" "}
            <Link href={`/decks/${id}`} className="underline">Back to the deck</Link>
          </p>
        ) : (
          <section className="flex flex-col gap-4 rounded-xl border-[2.5px] border-ink bg-paper p-6">
            <p className="text-zinc-800">
              Multiple choice, 4 options per question. Each correct answer earns 10 points; from the 3rd correct
              answer in a row you get 5 bonus points per answer. Wrong answers cost nothing.
            </p>
            {deck.bestScore !== null && <p className="text-sm text-zinc-700">Your best score on this deck: {deck.bestScore}%</p>}
            <p className="font-semibold">How many questions?</p>
            <div className="flex flex-wrap gap-3">
              {options.map((n) => (
                <button key={n} onClick={() => start(n)} disabled={busy} className="chunky bg-paper">
                  {n} questions
                </button>
              ))}
              <button onClick={() => start(Math.min(cardCount, 30))} disabled={busy} className="chunky bg-cobalt text-white">
                All {Math.min(cardCount, 30)} cards
              </button>
            </div>
            {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
          </section>
        )}
      </div>
    );
  }

  const total = quiz.questions.length;
  const answered = position + (feedback ? 1 : 0);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <header className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.08em] text-zinc-600">Quiz</p>
          <p className="text-2xl font-bold">{quiz.deckTitle}</p>
        </div>
        <p className="text-sm font-semibold" aria-live="polite">{points} points this quiz</p>
      </header>

      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium" aria-hidden="true">Question {position + 1} of {total}</p>
        <div
          role="progressbar"
          aria-label="Questions answered"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={answered}
          aria-valuetext={`${answered} of ${total} questions answered`}
          className="h-3 overflow-hidden rounded-full border-2 border-ink bg-paper"
        >
          <div className="h-full bg-cobalt transition-[width] duration-300" style={{ width: `${(answered / total) * 100}%` }} />
        </div>
      </div>

      <section className="flex flex-col gap-4 rounded-xl border-[2.5px] border-ink bg-paper p-4 sm:p-6 shadow-[6px_6px_0_var(--color-ink)]">
        <h1 ref={headingRef} tabIndex={-1} className="text-xl font-semibold leading-snug outline-none sm:text-2xl">
          <span className="sr-only">Question {position + 1} of {total}: </span>
          {question.question}
        </h1>
        <ul className="flex flex-col gap-3">
          {question.options.map((option, i) => {
            const isCorrect = feedback !== null && i === feedback.correctIndex;
            const isWrongChoice = feedback !== null && i === chosen && !feedback.correct;
            const style = isCorrect
              ? "border-green-700 bg-green-50"
              : isWrongChoice
                ? "border-red-700 bg-red-50"
                : feedback
                  ? "border-zinc-300 bg-white text-zinc-500"
                  : "border-ink bg-white hover:bg-banana/40";
            return (
              <li key={i}>
                <button
                  onClick={() => choose(i)}
                  disabled={feedback !== null || busy}
                  className={`flex min-h-14 w-full items-center gap-3 rounded-lg border-2 px-4 py-2 text-left font-medium focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-cobalt disabled:cursor-default ${style}`}
                >
                  <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-md border-2 border-current text-sm font-bold">
                    {LETTERS[i]}
                  </span>
                  {/* On a phone the label goes under the option, so the text keeps its width. */}
                  <span className="flex flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                    <span>{option}</span>
                    {isCorrect && <span className="shrink-0 text-sm font-bold text-green-800">✓ Correct answer</span>}
                    {isWrongChoice && <span className="shrink-0 text-sm font-bold text-red-800">✗ Your answer</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        <div aria-live="polite">
          {feedback && (
            <div className={`flex flex-col gap-2 rounded-lg p-4 ${feedback.correct ? "bg-green-50" : "bg-red-50"}`}>
              <p className="font-bold">
                {feedback.correct ? `Correct! +${feedback.points} points` : "Not quite."}
                {feedback.correct && feedback.streak >= 3 && ` · ${feedback.streak} in a row (streak bonus)`}
              </p>
              {feedback.explanation && <p>{feedback.explanation}</p>}
              {feedback.sourceExcerpt && (
                <p className="text-sm text-zinc-700">
                  From your material{feedback.sourceLocation && ` (${feedback.sourceLocation})`}: “{feedback.sourceExcerpt}”
                </p>
              )}
            </div>
          )}
        </div>
      </section>

      {error && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="hidden text-sm text-zinc-600 sm:block">Keys 1-4 choose an answer; Enter continues.</p>
        {feedback && (
          <button ref={nextRef} onClick={next} disabled={busy} className="chunky ml-auto bg-cobalt text-white">
            {isLast ? (busy ? "Saving…" : "See results") : "Next question"}
          </button>
        )}
      </div>
    </div>
  );
}
