"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { api, GAME_LABEL, type Challenge, type QuizStart } from "@/lib/api";
import { useAction, useApi } from "@/lib/useApi";
import { formatDate, place } from "./ChallengesView";
import { PersonRow } from "./FriendsView";
import { GameRound } from "./GameRound";
import { Loading, PageError } from "./PageStatus";
import { smallButton } from "./styles";
import { useRefreshUser } from "./UserProvider";

const STATUS = { invited: "Not played yet", playing: "Playing", finished: "Played", declined: "Declined" };
const duration = (ms: number) => {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} s`;
  if (s < 3600) return `${Math.floor(s / 60)} min ${s % 60} s`;
  return `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`;
};

// /challenges/[id]: play it, then see the ranking.
export function ChallengeView() {
  const { id } = useParams<{ id: string }>();
  const { data, error, reload } = useApi<{ challenge: Challenge }>(`/challenges/${id}`);
  const refreshUser = useRefreshUser();
  const action = useAction();
  const [game, setGame] = useState<QuizStart | null>(null);

  if (error) return <PageError message={error} />;
  if (!data) return <Loading />;
  const c = data.challenge;

  if (game) return <GameRound game={game} onFinished={() => { setGame(null); reload(); }} />;

  const start = () => action.run(async () => setGame(await api<QuizStart>(`/challenges/${id}/start`, { method: "POST" })));
  const decline = () =>
    action.run(async () => {
      await api(`/challenges/${id}/decline`, { method: "POST" });
      reload();
      await refreshUser();
    });
  const canPlay = !c.over && (c.myStatus === "invited" || c.myStatus === "playing");
  const mine = c.players.find((p) => p.isMe)!;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <header>
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-zinc-600">Challenge{c.groupName && ` · ${c.groupName}`}</p>
        <h1 className="text-2xl font-bold">{c.deckTitle}</h1>
        <p className="text-zinc-600">
          {GAME_LABEL[c.mode]} · {c.total} questions · {c.over ? "ended" : `play before ${formatDate(c.expiresAt)}`}
        </p>
      </header>

      {canPlay && (
        <section className="flex flex-col items-start gap-4 rounded-xl border-[2.5px] border-ink bg-banana p-5 shadow-[6px_6px_0_var(--color-ink)]">
          <p>You play once, and time counts from the moment you start: with equal points the faster player wins.</p>
          <div className="flex flex-wrap items-center gap-3">
            <button onClick={start} disabled={action.busy} className="chunky bg-cobalt text-white">{c.myStatus === "playing" ? "Continue" : "Start playing"}</button>
            {c.myStatus === "invited" && <button onClick={() => window.confirm("Decline this challenge?") && decline()} disabled={action.busy} className={`${smallButton} bg-white`}>Decline</button>}
          </div>
        </section>
      )}
      {action.error && <p role="alert" className="text-sm text-red-800">{action.error}</p>}

      {mine.result && (
        <section role="status" className="rounded-xl border-[2.5px] border-ink bg-banana p-5">
          <p className="text-2xl font-black">{mine.result.points} points{c.over ? ` · ${place(mine.result.rank)} place` : ""}</p>
          {!c.over && <p>You are {place(mine.result.rank)} for now. The others can still play.</p>}
          <Link href={`/quizzes/${c.myAttemptId}`} className="text-sm underline underline-offset-4">See your answers</Link>
        </section>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">{mine.result || c.over ? "Ranking" : "Players"}</h2>
        {canPlay && <p className="text-sm text-zinc-600">You see the results of the others after you have played.</p>}
        <ol className="divide-y divide-zinc-200 rounded-md border border-zinc-200 bg-white">
          {c.players.map((p) => (
            <PersonRow key={p.id} user={p.isMe ? { ...p, name: `${p.name} (you)` } : p}>
              {p.result ? (
                <span className="text-right">
                  <span className="font-bold">{place(p.result.rank)} · {p.result.points} points</span>
                  <span className="block text-sm text-zinc-600">{p.result.score} of {c.total} right · {duration(p.result.timeMs)}</span>
                </span>
              ) : (
                <span className="text-sm text-zinc-600">{c.over && p.status !== "declined" ? "Did not finish" : STATUS[p.status]}</span>
              )}
            </PersonRow>
          ))}
        </ol>
      </section>
      <Link href="/challenges" className="self-start text-sm underline underline-offset-4">All challenges</Link>
    </div>
  );
}
