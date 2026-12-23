"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api, type FriendList, type GroupSummary } from "@/lib/api";
import { useAction, useApi } from "@/lib/useApi";
import { FriendPicker } from "./FriendPicker";
import { Loading, PageError } from "./PageStatus";
import { emptyBox, inputClass, listBox } from "./styles";

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

// /groups: your class groups, and a form for a new one.
export function GroupsView() {
  const router = useRouter();
  const groups = useApi<{ groups: GroupSummary[] }>("/groups");
  const friends = useApi<FriendList>("/friends");
  const { busy, error, run } = useAction();
  const [creating, setCreating] = useState(false);
  const [members, setMembers] = useState<string[]>([]);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await run(async () => {
      const { id } = await api<{ id: string }>("/groups", { method: "POST", body: { name: form.get("name"), course: form.get("course"), memberIds: members } });
      router.push(`/groups/${id}`);
    });
  }

  if (groups.error) return <PageError message={groups.error} />;
  if (!groups.data) return <Loading />;
  const list = groups.data.groups;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold">Class groups</h1>
        {!creating && <button onClick={() => setCreating(true)} className="chunky bg-cobalt text-white">New group</button>}
      </div>

      {creating && (
        <form onSubmit={create} className="flex flex-col gap-4 rounded-xl border-[2.5px] border-ink p-5">
          <h2 className="text-lg font-semibold">New group</h2>
          <div className="flex flex-col gap-1">
            <label htmlFor="name" className="text-sm font-medium">Group name</label>
            <input id="name" name="name" required maxLength={60} autoFocus className={inputClass} />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="course" className="text-sm font-medium">Class (optional), for example a course code</label>
            <input id="course" name="course" maxLength={60} className={inputClass} />
          </div>
          {friends.data && friends.data.friends.length > 0 ? (
            <FriendPicker legend="Add friends" friends={friends.data.friends} chosen={members} onChange={setMembers} />
          ) : (
            <p className="text-sm text-zinc-600">You can add friends later. <Link href="/friends" className="underline">Find friends</Link></p>
          )}
          {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
          <div className="flex flex-wrap gap-3">
            <button type="submit" disabled={busy} className="chunky bg-cobalt text-white">Create group</button>
            <button type="button" onClick={() => setCreating(false)} className="chunky bg-paper">Cancel</button>
          </div>
        </form>
      )}

      {list.length === 0 ? (
        !creating && <p className={emptyBox}>No groups yet. Create one for a class and share decks with your classmates.</p>
      ) : (
        <ul className={listBox}>
          {list.map((g) => (
            <li key={g.id} className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3">
              <span>
                <Link href={`/groups/${g.id}`} className="font-medium underline-offset-2 hover:underline">{g.name}</Link>
                {g.course && <span className="block text-sm text-zinc-600">{g.course}</span>}
              </span>
              <span className="text-sm text-zinc-600">{count(g.members, "member")} · {count(g.decks, "deck")}{g.isOwner && " · you are the owner"}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
