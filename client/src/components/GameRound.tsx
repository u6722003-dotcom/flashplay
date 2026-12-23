"use client";

import { useEffect, useRef, useState, type FormEvent, type RefObject } from "react";
import { api, errorText, GAME_LABEL, type AnswerFeedback, type QuizQuestion, type QuizResult, type QuizStart } from "@/lib/api";
import { MatchBoards } from "./MatchBoards";
import { inputClass } from "./styles";
import { useRefreshUser } from "./UserProvider";

const LETTERS = ["A", "B", "C", "D"];

export type SendAnswer = (question: QuizQuestion, input: { chosenIndex?: number; text?: string }) => Promise<AnswerFeedback | null>;

// Plays one started game, whichever kind, for a deck or for a challenge. It keeps the score,
// the progress bar and the calls to the API; the server checks every answer.
export function GameRound({ game, onFinished }: { game: QuizStart; onFinished: (result: QuizResult) => void }) {
  const refreshUser = useRefreshUser();
  const [answered, setAnswered] = useState(game.answered);
  const [points, setPoints] = useState(game.points);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shownAt = useRef(0); // when the current question appeared, for timeMs

  const send: SendAnswer = async (question, input) => {
    if (busy) return null;
    setBusy(true);
    setError(null);
    try {
      const feedback = await api<AnswerFeedback>(`/quizzes/${game.attemptId}/answers`, {
        method: "POST",
        body: { cardId: question.cardId, ...input, timeMs: Math.min(Date.now() - shownAt.current, 3_600_000) },
      });
      setAnswered((n) => n + 1);
      setPoints((p) => p + feedback.points);
      return feedback;
    } catch (err) {
      setError(errorText(err, "Your answer could not be sent. Try again."));
      return null;
    } finally {
      setBusy(false);
    }
  };

  async function finish() {
    setBusy(true);
    setError(null);
    try {
      const result = await api<QuizResult>(`/quizzes/${game.attemptId}/finish`, { method: "POST" });
      await refreshUser().catch(() => {}); // header points; the results page works either way
      onFinished(result);
    } catch (err) {
      setBusy(false);
      setError(errorText(err, "Could not finish the game. Try again."));
    }
  }

  const props = { game, busy, send, finish, onShown: () => void (shownAt.current = Date.now()) };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <header className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.08em] text-zinc-600">{GAME_LABEL[game.mode]}</p>
          <p className="text-2xl font-bold">{game.deckTitle}</p>
        </div>
        <p className="text-sm font-semibold" aria-live="polite">{points} points this game</p>
      </header>

      <div
        role="progressbar"
        aria-label="Questions answered"
        aria-valuemin={0}
        aria-valuemax={game.total}
        aria-valuenow={answered}
        aria-valuetext={`${answered} of ${game.total} questions answered`}
        className="h-3 overflow-hidden rounded-full border-2 border-ink bg-paper"
      >
        <div className="h-full bg-cobalt transition-[width] duration-300" style={{ width: `${(answered / game.total) * 100}%` }} />
      </div>

      {game.questions.length === 0 ? (
        // A challenge that was left open after the last answer.
        <button onClick={finish} disabled={busy} className="chunky self-start bg-cobalt text-white">See results</button>
      ) : game.mode === "match" ? (
        <MatchBoards {...props} />
      ) : (
        <Questions {...props} />
      )}

      {error && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
    </div>
  );
}

export type RoundProps = { game: QuizStart; busy: boolean; send: SendAnswer; finish: () => void; onShown: () => void };

// Multiple choice and fill in the blanks: one question at a time.
function Questions({ game, busy, send, finish, onShown }: RoundProps) {
  const [position, setPosition] = useState(0);
  const [chosen, setChosen] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<AnswerFeedback | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const question = game.questions[position];
  const isLast = position === game.questions.length - 1;
  const number = game.answered + position + 1;

  // A new question: start its timer and move focus to it (for keyboard and screen readers).
  useEffect(() => {
    onShown();
    (inputRef.current ?? headingRef.current)?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the question changes
  }, [question]);

  // After answering, focus "Next" so Enter continues.
  useEffect(() => {
    if (feedback) nextRef.current?.focus();
  }, [feedback]);

  async function choose(index: number) {
    if (feedback || busy) return;
    setChosen(index);
    const result = await send(question, { chosenIndex: index });
    if (result) setFeedback(result);
    else setChosen(null);
  }

  async function type(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (feedback || busy) return;
    const text = String(new FormData(event.currentTarget).get("word") ?? "");
    const result = await send(question, { text });
    if (result) setFeedback(result);
  }

  function next() {
    if (isLast) return finish();
    setPosition((p) => p + 1);
    setChosen(null);
    setFeedback(null);
  }

  // Keys 1-4 (or A-D) pick an option.
  useEffect(() => {
    if (game.mode !== "choice") return;
    function onKey(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey || event.key.length !== 1) return;
      if ((event.target as HTMLElement).closest("input, textarea, select")) return;
      const index = Math.max("1234".indexOf(event.key), "abcd".indexOf(event.key.toLowerCase()));
      if (index >= 0) choose(index);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <>
      <section className="flex flex-col gap-4 rounded-xl border-[2.5px] border-ink bg-paper p-4 sm:p-6 shadow-[6px_6px_0_var(--color-ink)]">
        <p className="text-sm font-medium" aria-hidden="true">Question {number} of {game.total}</p>
        <h1 ref={headingRef} tabIndex={-1} className="text-xl font-semibold leading-snug outline-none sm:text-2xl">
          <span className="sr-only">Question {number} of {game.total}: </span>
          {question.question}
        </h1>
        {game.mode === "blank" ? (
          <BlankForm key={question.cardId} question={question} feedback={feedback} busy={busy} onSubmit={type} inputRef={inputRef} />
        ) : (
          <ul className="flex flex-col gap-3">
            {question.options!.map((option, i) => {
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
        )}

        <div aria-live="polite">{feedback && <Feedback feedback={feedback} showAnswer={game.mode === "blank"} />}</div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="hidden text-sm text-zinc-600 sm:block">
          {game.mode === "choice" ? "Keys 1-4 choose an answer; Enter continues." : "Enter checks your word, then continues."}
        </p>
        {feedback && (
          <button ref={nextRef} onClick={next} disabled={busy} className="chunky ml-auto bg-cobalt text-white">
            {isLast ? (busy ? "Saving…" : "See results") : "Next question"}
          </button>
        )}
      </div>
    </>
  );
}

function BlankForm({
  question,
  feedback,
  busy,
  onSubmit,
  inputRef,
}: {
  question: QuizQuestion;
  feedback: AnswerFeedback | null;
  busy: boolean;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  inputRef: RefObject<HTMLInputElement | null>;
}) {
  const [before, after] = (question.text ?? "").split("_____");
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <p className="text-lg leading-relaxed">
        {before}
        <span className="mx-1 inline-block min-w-20 border-b-[3px] border-ink bg-banana/40 px-2 text-center font-bold">
          {feedback ? feedback.answer : <span className="sr-only">missing word</span>}&nbsp;
        </span>
        {after}
      </p>
      <div className="flex flex-col gap-1">
        <label htmlFor="word" className="text-sm font-medium">What is missing? ({question.letters} characters)</label>
        <div className="flex flex-wrap gap-3">
          <input
            ref={inputRef}
            id="word"
            name="word"
            required
            maxLength={100}
            readOnly={feedback !== null}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            className={`${inputClass} min-w-48 flex-1`}
          />
          {!feedback && <button type="submit" disabled={busy} className="chunky bg-cobalt text-white">Check</button>}
        </div>
        <p className="text-sm text-zinc-600">Capital letters do not matter, and one small typo in a longer word is fine.</p>
      </div>
    </form>
  );
}

export function Feedback({ feedback, showAnswer }: { feedback: AnswerFeedback; showAnswer?: boolean }) {
  return (
    <div className={`flex flex-col gap-2 rounded-lg p-4 ${feedback.correct ? "bg-green-50" : "bg-red-50"}`}>
      <p className="font-bold">
        {feedback.correct ? `Correct! +${feedback.points} points` : showAnswer ? `Not quite. The answer is “${feedback.answer}”.` : "Not quite."}
        {feedback.correct && feedback.streak >= 3 && ` · ${feedback.streak} in a row (streak bonus)`}
      </p>
      {feedback.explanation && <p>{feedback.explanation}</p>}
      {feedback.sourceExcerpt && (
        <p className="text-sm text-zinc-700">
          From your material{feedback.sourceLocation && ` (${feedback.sourceLocation})`}: “{feedback.sourceExcerpt}”
        </p>
      )}
    </div>
  );
}
