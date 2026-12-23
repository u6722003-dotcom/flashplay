"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api, type Deck, type FriendList, type GameMode, type GroupDetail, type OpenDeck } from "@/lib/api";
import { useAction, useApi } from "@/lib/useApi";
import { FriendPicker } from "./FriendPicker";
import { ModePicker } from "./ModePicker";
import { Loading, PageError } from "./PageStatus";
import { emptyBox, inputClass } from "./styles";

type Choices = { decks: { id: string; title: string; cards: number }[]; group: GroupDetail | null };

// /challenges/new, optionally with ?deck=, ?friend= or ?group= already chosen.
export function NewChallenge() {
  const params = useSearchParams();
  const groupId = params.get("group");
  const deckId = params.get("deck");
  const own = useApi<{ decks: Deck[] }>("/decks");
  // With a group: its shared decks can be used too. "/groups" is a harmless call without one.
  const group = useApi<{ group?: GroupDetail }>(groupId ? `/groups/${groupId}` : "/groups");
  const extra = useApi<{ deck?: OpenDeck }>(deckId ? `/decks/${deckId}` : "/decks");
  const friends = useApi<FriendList>("/friends");

  const error = own.error ?? group.error ?? extra.error ?? friends.error;
  if (error) return <PageError message={error} />;
  if (!own.data || !group.data || !extra.data || !friends.data) return <Loading />;

  const decks = new Map<string, Choices["decks"][number]>();
  for (const d of own.data.decks) if (d.status === "ready") decks.set(d.id, { id: d.id, title: d.title, cards: d.cardCount });
  for (const d of group.data.group?.decks ?? []) if (!decks.has(d.id)) decks.set(d.id, { id: d.id, title: `${d.title} (shared)`, cards: d.cardCount });
  const picked = extra.data.deck;
  if (picked && !decks.has(picked.id)) decks.set(picked.id, { id: picked.id, title: `${picked.title} (shared)`, cards: picked.cardCount });

  return (
    <ChallengeForm
      choices={{ decks: [...decks.values()].filter((d) => d.cards >= 4), group: group.data.group ?? null }}
      friends={friends.data.friends}
      deckId={deckId}
      friendId={params.get("friend")}
    />
  );
}

function ChallengeForm({ choices, friends, deckId, friendId }: { choices: Choices; friends: FriendList["friends"]; deckId: string | null; friendId: string | null }) {
  const router = useRouter();
  const { busy, error, run } = useAction();
  const [mode, setMode] = useState<GameMode>("choice");
  const [chosen, setChosen] = useState<string[]>(friends.some((f) => f.id === friendId) ? [friendId!] : []);
  const { decks, group } = choices;

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await run(async () => {
      const { id } = await api<{ id: string }>("/challenges", {
        method: "POST",
        body: {
          deckId: form.get("deck"),
          mode,
          count: Number(form.get("count")),
          hours: Number(form.get("hours")),
          ...(group ? { groupId: group.id } : { friendIds: chosen }),
        },
      });
      router.push(`/challenges/${id}`);
    });
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <h1 className="text-2xl font-bold">New challenge</h1>
      {decks.length === 0 ? (
        <p className={emptyBox}>You need a deck with at least 4 cards. <Link href="/upload" className="underline">Upload a document</Link></p>
      ) : !group && friends.length === 0 ? (
        <p className={emptyBox}>You need a friend to compete with. <Link href="/friends" className="underline">Find friends</Link></p>
      ) : (
        <form onSubmit={create} className="flex flex-col gap-5 rounded-xl border-[2.5px] border-ink p-5">
          <p>Everyone gets the same questions and plays once, whenever they want before the time is up. Most points win; the faster player wins a tie.</p>
          <div className="flex flex-col gap-1">
            <label htmlFor="deck" className="text-sm font-medium">Deck</label>
            <select id="deck" name="deck" defaultValue={deckId ?? undefined} className={inputClass}>
              {decks.map((d) => <option key={d.id} value={d.id}>{d.title} · {d.cards} cards</option>)}
            </select>
          </div>
          <ModePicker value={mode} onChange={setMode} />
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <label htmlFor="count" className="text-sm font-medium">Questions (fewer if the deck is smaller)</label>
              <select id="count" name="count" defaultValue="10" className={inputClass}>
                {[5, 10, 20, 30].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="hours" className="text-sm font-medium">Time to play</label>
              <select id="hours" name="hours" defaultValue="72" className={inputClass}>
                <option value="24">1 day</option>
                <option value="72">3 days</option>
                <option value="168">1 week</option>
              </select>
            </div>
          </div>
          {group ? (
            <p className="rounded-lg bg-banana/40 p-3">Players: everyone in <strong>{group.name}</strong> ({group.members.length} members, with you)</p>
          ) : (
            <FriendPicker legend="Who do you challenge?" friends={friends} chosen={chosen} onChange={setChosen} />
          )}
          {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
          <button type="submit" disabled={busy || (!group && chosen.length === 0)} className="chunky self-start bg-cobalt text-white">
            {busy ? "Creating…" : "Send challenge"}
          </button>
        </form>
      )}
    </div>
  );
}
