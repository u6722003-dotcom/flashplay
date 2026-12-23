"use client";

import Link from "next/link";
import { GAME_LABEL, type Challenge } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { Loading, PageError } from "./PageStatus";
import { emptyBox, listBox } from "./styles";

const dateFormat = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
export const formatDate = (iso: string) => dateFormat.format(new Date(iso));

function statusText(c: Challenge): string {
  const me = c.players.find((p) => p.isMe)!;
  if (c.myStatus === "declined") return "You declined";
  if (c.over) return me.result ? `Ended · you came ${place(me.result.rank)}` : "Ended · you did not finish";
  if (c.myStatus === "finished") return "You played · waiting for the others";
  return c.myStatus === "playing" ? "Started, not finished" : "Your turn";
}
export const place = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;

// /challenges: the ones to play first, then all others.
export function ChallengesView() {
  const { data, error } = useApi<{ challenges: Challenge[] }>("/challenges");
  if (error) return <PageError message={error} />;
  if (!data) return <Loading />;
  const open = data.challenges.filter((c) => !c.over && (c.myStatus === "invited" || c.myStatus === "playing"));
  const rest = data.challenges.filter((c) => !open.includes(c));

  const list = (items: Challenge[]) => (
    <ul className={listBox}>
      {items.map((c) => (
        <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <span className="min-w-0">
            <Link href={`/challenges/${c.id}`} className="font-medium underline-offset-2 hover:underline">{c.deckTitle}</Link>
            <span className="block text-sm text-zinc-600">
              {GAME_LABEL[c.mode]} · {c.players.length} players · by {c.players.find((p) => p.isMe)?.id === c.creator.id ? "you" : c.creator.name}
              {c.groupName && ` in ${c.groupName}`}
            </span>
          </span>
          <span className="text-sm">
            <span className="font-medium">{statusText(c)}</span>
            {!c.over && <span className="block text-zinc-600">until {formatDate(c.expiresAt)}</span>}
          </span>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold">Challenges</h1>
        <Link href="/challenges/new" className="chunky inline-flex items-center bg-cobalt text-white">New challenge</Link>
      </div>
      {data.challenges.length === 0 && <p className={emptyBox}>No challenges yet. Pick a deck and compete with your friends.</p>}
      {open.length > 0 && <section className="flex flex-col gap-3"><h2 className="text-lg font-semibold">Your turn</h2>{list(open)}</section>}
      {rest.length > 0 && <section className="flex flex-col gap-3"><h2 className="text-lg font-semibold">Played and ended</h2>{list(rest)}</section>}
    </div>
  );
}
