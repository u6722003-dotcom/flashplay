"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import type { UserPage } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { Avatar } from "./Avatar";
import { Loading, PageError } from "./PageStatus";
import { listBox } from "./styles";

const RELATION_TEXT = { self: "This is you", friend: "You are friends", incoming: "Wants to be your friend", outgoing: "Friend request sent", none: "In a group with you" };

// /users/[id]: a friend's or group member's page.
export function UserPageView() {
  const { id } = useParams<{ id: string }>();
  const { data, error } = useApi<{ user: UserPage }>(`/users/${id}`);
  if (error) return <PageError message={error} />;
  if (!data) return <Loading />;
  const { user } = data;
  const since = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" }).format(new Date(user.memberSince));
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6">
      <header className="flex items-center gap-4">
        <Avatar user={user} large />
        <div className="min-w-0">
          <h1 className="text-2xl font-bold">{user.name}</h1>
          <p className="break-all text-zinc-600">@{user.username} · {RELATION_TEXT[user.relation]}</p>
        </div>
      </header>
      {user.bio && <p className="whitespace-pre-line break-words">{user.bio}</p>}
      <dl className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border-[2.5px] border-ink bg-banana p-4">
          <dt className="text-xs font-bold uppercase tracking-[0.08em]">Points</dt>
          <dd className="text-3xl font-black">{user.points}</dd>
        </div>
        <div className="rounded-xl border-2 border-zinc-300 p-4">
          <dt className="text-xs font-bold uppercase tracking-[0.08em] text-zinc-600">Games played</dt>
          <dd className="text-3xl font-black">{user.quizzes}</dd>
        </div>
      </dl>
      <div className="flex flex-wrap gap-3">
        {user.relation === "friend" && <Link href={`/challenges/new?friend=${user.id}`} className="chunky inline-flex items-center bg-cobalt text-white">Challenge {user.name}</Link>}
        {user.relation === "self" && <Link href="/profile" className="chunky inline-flex items-center bg-paper">Edit your profile</Link>}
        {user.relation === "incoming" && <Link href="/friends" className="chunky inline-flex items-center bg-cobalt text-white">Answer the request</Link>}
      </div>
      {user.groups.length > 0 && user.relation !== "self" && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Classes you share</h2>
          <ul className={listBox}>
            {user.groups.map((g) => (
              <li key={g.id} className="px-4 py-3">
                <Link href={`/groups/${g.id}`} className="font-medium underline-offset-2 hover:underline">{g.name}</Link>
                {g.course && <span className="block text-sm text-zinc-600">{g.course}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="text-sm text-zinc-600">On FlashPlay since {since}</p>
    </div>
  );
}
