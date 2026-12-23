"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api, type Deck, type FriendList, type GroupDetail } from "@/lib/api";
import { useAction, useApi } from "@/lib/useApi";
import { FriendPicker } from "./FriendPicker";
import { PersonRow } from "./FriendsView";
import { GroupChat } from "./GroupChat";
import { Loading, PageError } from "./PageStatus";
import { emptyBox, inputClass, listBox, smallButton, smallDanger, smallPrimary } from "./styles";
import { useUser } from "./UserProvider";

// /groups/[id]: shared decks, weekly ranking and chat of one class group.
export function GroupView() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const me = useUser();
  const { data, error, reload } = useApi<{ group: GroupDetail }>(`/groups/${id}`);
  const friends = useApi<FriendList>("/friends");
  const decks = useApi<{ decks: Deck[] }>("/decks");
  const { busy, error: actionError, run } = useAction();
  const [panel, setPanel] = useState<"none" | "people" | "edit">("none");
  const [chosen, setChosen] = useState<string[]>([]);

  if (error) return <PageError message={error} />;
  if (!data || !me) return <Loading />;
  const { group } = data;

  const change = (action: () => Promise<unknown>) => run(async () => { await action(); reload(); });
  const leavePage = (action: () => Promise<unknown>) => run(async () => { await action(); router.push("/groups"); });

  const memberIds = new Set(group.members.map((m) => m.id));
  const canAdd = friends.data?.friends.filter((f) => !memberIds.has(f.id)) ?? [];
  const sharedIds = new Set(group.decks.map((d) => d.id));
  const canShare = decks.data?.decks.filter((d) => d.status === "ready" && !sharedIds.has(d.id)) ?? [];

  async function share(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const deckId = new FormData(event.currentTarget).get("deck");
    await change(() => api(`/groups/${id}/decks`, { method: "POST", body: { deckId } }));
  }
  async function addPeople() {
    if (await change(() => api(`/groups/${id}/members`, { method: "POST", body: { memberIds: chosen } }))) {
      setChosen([]);
      setPanel("none");
    }
  }
  async function edit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (await change(() => api(`/groups/${id}`, { method: "PATCH", body: { name: form.get("name"), course: form.get("course") } }))) setPanel("none");
  }

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold break-words">{group.name}</h1>
          {group.course && <p className="text-zinc-600">{group.course}</p>}
        </div>
        {group.members.length > 1 && (
          <Link href={`/challenges/new?group=${id}`} className="chunky inline-flex items-center bg-banana">Challenge the group</Link>
        )}
      </header>

      {actionError && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">{actionError}</p>}

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Shared decks</h2>
        {group.decks.length === 0 ? (
          <p className={emptyBox}>No decks shared yet.</p>
        ) : (
          <ul className={listBox}>
            {group.decks.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <span className="min-w-0">
                  <Link href={`/decks/${d.id}`} className="font-medium underline-offset-2 hover:underline">{d.title}</Link>
                  <span className="block text-sm text-zinc-600">{d.cardCount} cards · shared by {d.sharedBy}</span>
                </span>
                {d.canRemove && (
                  <button onClick={() => change(() => api(`/groups/${id}/decks/${d.id}`, { method: "DELETE" }))} disabled={busy} aria-label={`Stop sharing ${d.title}`} className={smallButton}>
                    Stop sharing
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {canShare.length > 0 && (
          <form onSubmit={share} className="flex flex-col gap-1">
            <label htmlFor="deck" className="text-sm font-medium">Share one of your decks (members see the cards, not your document)</label>
            <div className="flex flex-wrap gap-2">
              <select id="deck" name="deck" className={`${inputClass} min-w-48 flex-1`}>
                {canShare.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}
              </select>
              <button type="submit" disabled={busy} className={smallPrimary}>Share deck</button>
            </div>
          </form>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold">Ranking and members</h2>
          <p className="text-sm text-zinc-600">Points earned in the last 7 days</p>
        </div>
        <ol className={listBox}>
          {group.members.map((m) => (
            <PersonRow key={m.id} user={m} link>
              {m.isOwner && <span className="text-sm text-zinc-600">owner</span>}
              <span className="min-w-20 text-right">
                <span className="font-bold tabular-nums">{m.weekPoints}</span> <span className="text-sm">points</span>
                <span className="block text-xs text-zinc-600">{m.points} in total</span>
              </span>
              {group.isOwner && m.id !== me.id && (
                <button
                  onClick={() => window.confirm(`Remove ${m.name} from the group?`) && change(() => api(`/groups/${id}/members/${m.id}`, { method: "DELETE" }))}
                  disabled={busy}
                  aria-label={`Remove ${m.name}`}
                  className={smallDanger}
                >
                  Remove
                </button>
              )}
            </PersonRow>
          ))}
        </ol>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setPanel(panel === "people" ? "none" : "people")} aria-expanded={panel === "people"} className={smallButton}>Add friends</button>
          {group.isOwner && <button onClick={() => setPanel(panel === "edit" ? "none" : "edit")} aria-expanded={panel === "edit"} className={smallButton}>Edit group</button>}
          <button
            onClick={() => window.confirm("Leave this group? Decks you shared here will be taken out.") && leavePage(() => api(`/groups/${id}/members/${me.id}`, { method: "DELETE" }))}
            disabled={busy}
            className={smallButton}
          >
            Leave group
          </button>
          {group.isOwner && (
            <button
              onClick={() => window.confirm("Delete this group and its messages for everyone? This cannot be undone.") && leavePage(() => api(`/groups/${id}`, { method: "DELETE" }))}
              disabled={busy}
              className={smallDanger}
            >
              Delete group
            </button>
          )}
        </div>
        {panel === "people" && (
          <div className="flex flex-col items-start gap-3">
            {canAdd.length === 0 ? (
              <p className="text-sm text-zinc-600">All your friends are already here. <Link href="/friends" className="underline">Find more friends</Link></p>
            ) : (
              <>
                <div className="w-full"><FriendPicker legend="Choose friends to add" friends={canAdd} chosen={chosen} onChange={setChosen} /></div>
                <button onClick={addPeople} disabled={busy || chosen.length === 0} className={smallPrimary}>Add to group</button>
              </>
            )}
          </div>
        )}
        {panel === "edit" && (
          <form onSubmit={edit} className="flex flex-col items-start gap-3">
            <label htmlFor="name" className="text-sm font-medium">Group name</label>
            <input id="name" name="name" defaultValue={group.name} required maxLength={60} className={inputClass} />
            <label htmlFor="course" className="text-sm font-medium">Class (optional)</label>
            <input id="course" name="course" defaultValue={group.course} maxLength={60} className={inputClass} />
            <button type="submit" disabled={busy} className={smallPrimary}>Save</button>
          </form>
        )}
      </section>

      <GroupChat groupId={id} />
    </div>
  );
}
