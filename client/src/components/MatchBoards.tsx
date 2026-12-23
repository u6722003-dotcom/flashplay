"use client";

import { useEffect, useRef, useState } from "react";
import type { AnswerFeedback } from "@/lib/api";
import { Feedback, type RoundProps } from "./GameRound";

const itemClass =
  "flex min-h-14 w-full items-center rounded-lg border-2 px-3 py-2 text-left text-sm font-medium break-words focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-cobalt disabled:cursor-default sm:text-base";

// Column matching: choose a question on the left, then its answer on the right. Each question
// gets one try; after a wrong try the right pair is shown and both are taken off the board.
export function MatchBoards({ game, busy, send, finish, onShown }: RoundProps) {
  const boards = [...new Set(game.questions.map((q) => q.board!))];
  const [at, setAt] = useState(0);
  const [selected, setSelected] = useState<string | null>(null); // cardId
  const [results, setResults] = useState<Record<string, AnswerFeedback>>({});
  const [last, setLast] = useState<AnswerFeedback | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);

  const board = boards[at];
  const questions = game.questions.filter((q) => q.board === board);
  const options = questions[0].options!;
  const done = questions.every((q) => results[q.cardId]);
  const used = new Set([
    ...game.used.filter((u) => u.board === board).map((u) => u.index),
    ...questions.flatMap((q) => results[q.cardId]?.correctIndex ?? []),
  ]);

  useEffect(() => {
    onShown();
    headingRef.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the board changes
  }, [board]);
  useEffect(() => {
    if (done) nextRef.current?.focus();
  }, [done]);

  async function pick(index: number) {
    const question = questions.find((q) => q.cardId === selected);
    if (!question || busy) return;
    const feedback = await send(question, { chosenIndex: index });
    if (!feedback) return;
    setResults((r) => ({ ...r, [question.cardId]: feedback }));
    setLast(feedback);
    setSelected(null);
    onShown();
  }

  function next() {
    if (at === boards.length - 1) return finish();
    setAt(at + 1);
    setLast(null);
  }

  return (
    <>
      <section className="flex flex-col gap-4 rounded-xl border-[2.5px] border-ink bg-paper p-4 shadow-[6px_6px_0_var(--color-ink)] sm:p-6">
        <h1 ref={headingRef} tabIndex={-1} className="text-xl font-semibold outline-none">
          Match each question with its answer
          {boards.length > 1 && <span className="ml-2 text-sm font-medium text-zinc-700">Board {at + 1} of {boards.length}</span>}
        </h1>
        <p className="text-sm text-zinc-700">
          {selected ? "Now choose its answer on the right." : done ? "Board complete." : "Choose a question on the left first."}
        </p>
        <div className="grid grid-cols-2 gap-3 sm:gap-5">
          <ul aria-label="Questions" className="flex flex-col gap-3">
            {questions.map((q) => {
              const result = results[q.cardId];
              const style = result
                ? result.correct ? "border-green-700 bg-green-50" : "border-red-700 bg-red-50"
                : selected === q.cardId ? "border-ink bg-banana" : "border-ink bg-white hover:bg-banana/40";
              return (
                <li key={q.cardId}>
                  <button onClick={() => setSelected(q.cardId)} disabled={Boolean(result) || busy} aria-pressed={selected === q.cardId} className={`${itemClass} ${style}`}>
                    <span className="min-w-0">
                      {q.question}
                      {result && (
                        <span className={`mt-1 block text-sm font-bold ${result.correct ? "text-green-800" : "text-red-800"}`}>
                          {result.correct ? "✓ " : "✗ Answer: "}{result.answer}
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <ul aria-label="Answers" className="flex flex-col gap-3">
            {options.map((option, i) => (
              <li key={i}>
                <button
                  onClick={() => pick(i)}
                  disabled={used.has(i) || !selected || busy}
                  className={`${itemClass} ${used.has(i) ? "border-zinc-300 bg-transparent text-zinc-600 line-through" : "border-ink bg-white enabled:hover:bg-banana/40"}`}
                >
                  <span className="min-w-0">{option}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div aria-live="polite">{last && <Feedback feedback={last} showAnswer />}</div>
      </section>
      {done && (
        <button ref={nextRef} onClick={next} disabled={busy} className="chunky self-end bg-cobalt text-white">
          {at === boards.length - 1 ? (busy ? "Saving…" : "See results") : "Next board"}
        </button>
      )}
    </>
  );
}
