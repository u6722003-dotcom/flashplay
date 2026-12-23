"use client";

import Link from "next/link";
import { useState, type FormEvent, type ReactNode } from "react";
import { api, type FoundUser, type FriendList, type Relation, type UserCard } from "@/lib/api";
import { useAction, useApi } from "@/lib/useApi";
import { Avatar } from "./Avatar";
import { ConfirmEmailNotice } from "./ConfirmEmailNotice";
import { Loading, PageError } from "./PageStatus";
import { emptyBox, inputClass, listBox, smallButton, smallDanger, smallPrimary } from "./styles";
import { useRefreshUser } from "./UserProvider";

export function PersonRow({ user, link = false, children }: { user: UserCard; link?: boolean; children?: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-3">
      <Avatar user={user} />
      <span className="min-w-36 flex-1">
        {link ? (
          <Link href={`/users/${user.id}`} className="font-medium underline-offset-2 hover:underline">{user.name}</Link>
        ) : (
          <span className="font-medium">{user.name}</span>
        )}
        <span className="block text-sm break-all text-zinc-600">@{user.username}</span>
      </span>
      {children}
    </li>
  );
}

// /friends: search, requests and the friend list.
export function FriendsView() {
  const { data, error, reload } = useApi<FriendList>("/friends");
  const refreshUser = useRefreshUser();
  const action = useAction();
  const [found, setFound] = useState<FoundUser[] | null>(null);

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = String(new FormData(event.currentTarget).get("query"));
    await action.run(async () => {
      const { users } = await api<{ users: FoundUser[] }>("/users/search", { method: "POST", body: { query } });
      setFound(users);
    });
  }

  // Every change also updates the search results, the lists and the badge in the header.
  async function change(user: UserCard, request: () => Promise<Relation>) {
    await action.run(async () => {
      const relation = await request();
      setFound((all) => all && all.map((u) => (u.id === user.id ? { ...u, relation } : u)));
      reload();
      await refreshUser();
    });
  }
  const add = (u: UserCard) => change(u, async () => (await api<{ relation: Relation }>("/friends", { method: "POST", body: { userId: u.id } })).relation);
  const accept = (u: UserCard) => change(u, async () => { await api(`/friends/${u.id}/accept`, { method: "POST" }); return "friend"; });
  const remove = (u: UserCard) => change(u, async () => { await api(`/friends/${u.id}`, { method: "DELETE" }); return "none"; });

  if (error) return <PageError message={error} />;
  if (!data) return <Loading />;

  const requestButtons = (u: UserCard) => (
    <span className="flex gap-2">
      <button onClick={() => accept(u)} disabled={action.busy} aria-label={`Accept ${u.name}`} className={smallPrimary}>Accept</button>
      <button onClick={() => remove(u)} disabled={action.busy} aria-label={`Decline ${u.name}`} className={smallButton}>Decline</button>
    </span>
  );

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-2xl font-bold">Friends</h1>
      <ConfirmEmailNotice />

      <section className="flex flex-col gap-3">
        <form onSubmit={search} role="search" className="flex flex-col gap-1">
          <label htmlFor="query" className="text-sm font-medium">Find people by username or full e-mail address</label>
          <div className="flex flex-wrap gap-3">
            <input id="query" name="query" required minLength={3} maxLength={254} autoComplete="off" autoCapitalize="none" spellCheck={false} className={`${inputClass} min-w-48 flex-1`} />
            <button type="submit" disabled={action.busy} className="chunky bg-cobalt text-white">Search</button>
          </div>
        </form>
        {action.error && <p role="alert" className="text-sm text-red-800">{action.error}</p>}
        <div aria-live="polite">
          {found && found.length === 0 && <p className={emptyBox}>Nobody found. Usernames match from the start; an e-mail must be complete and confirmed.</p>}
          {found && found.length > 0 && (
            <ul aria-label="Search results" className={listBox}>
              {found.map((u) => (
                <PersonRow key={u.id} user={u}>
                  {u.relation === "none" && <button onClick={() => add(u)} disabled={action.busy} aria-label={`Add ${u.name}`} className={smallPrimary}>Add friend</button>}
                  {u.relation === "outgoing" && <span className="text-sm text-zinc-600">Request sent</span>}
                  {u.relation === "friend" && <span className="text-sm text-green-800">Friends</span>}
                  {u.relation === "incoming" && requestButtons(u)}
                </PersonRow>
              ))}
            </ul>
          )}
        </div>
      </section>

      {data.incoming.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Requests for you ({data.incoming.length})</h2>
          <ul className={listBox}>{data.incoming.map((u) => <PersonRow key={u.id} user={u} link>{requestButtons(u)}</PersonRow>)}</ul>
        </section>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Your friends ({data.friends.length})</h2>
        {data.friends.length === 0 ? (
          <p className={emptyBox}>No friends yet. Search for a classmate above.</p>
        ) : (
          <ul className={listBox}>
            {data.friends.map((u) => (
              <PersonRow key={u.id} user={u} link>
                <Link href={`/challenges/new?friend=${u.id}`} aria-label={`Challenge ${u.name}`} className={smallButton}>Challenge</Link>
                <button onClick={() => window.confirm(`Remove ${u.name} from your friends?`) && remove(u)} disabled={action.busy} aria-label={`Remove ${u.name}`} className={smallDanger}>Remove</button>
              </PersonRow>
            ))}
          </ul>
        )}
      </section>

      {data.outgoing.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Waiting for an answer</h2>
          <ul className={listBox}>
            {data.outgoing.map((u) => (
              <PersonRow key={u.id} user={u} link>
                <button onClick={() => remove(u)} disabled={action.busy} aria-label={`Cancel request to ${u.name}`} className={smallButton}>Cancel</button>
              </PersonRow>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
