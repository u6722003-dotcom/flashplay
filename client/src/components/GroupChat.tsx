"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { api, errorText, type ChatMessage } from "@/lib/api";
import { useAction } from "@/lib/useApi";
import { Avatar } from "./Avatar";
import { inputClass, smallButton } from "./styles";

const POLL_MS = 5000;
const timeFormat = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
type Page = { messages: ChatMessage[]; hasMore: boolean };

// The group's message board. It asks the server for the newest messages every 5 seconds while
// the page is visible: simpler than WebSockets, and enough for a class group.
export function GroupChat({ groupId }: { groupId: string }) {
  const [newest, setNewest] = useState<Page | null>(null);
  const [older, setOlder] = useState<Page | null>(null); // loaded with the "earlier" button
  const [loadError, setLoadError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const { busy, error, run } = useAction();
  const listRef = useRef<HTMLOListElement>(null);

  const load = useCallback(
    () =>
      api<Page>(`/groups/${groupId}/messages`)
        .then((page) => {
          setNewest(page);
          setLoadError(null);
        })
        .catch((err) => setLoadError(errorText(err))),
    [groupId],
  );

  useEffect(() => {
    load();
    const timer = setInterval(() => document.visibilityState === "visible" && load(), POLL_MS);
    return () => clearInterval(timer);
  }, [load]);

  // Newest messages at the bottom: scroll there when one arrives.
  const lastId = newest?.messages.at(-1)?.id;
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [lastId]);

  // Ids grow over time, so older pages end where the newest page begins.
  const firstNew = newest?.messages[0]?.id;
  const messages = [...(older?.messages ?? []).filter((m) => !firstNew || m.id < firstNew), ...(newest?.messages ?? [])];
  const hasMore = (older ?? newest)?.hasMore;

  const loadOlder = () =>
    run(async () => {
      const page = await api<Page>(`/groups/${groupId}/messages?before=${messages[0].id}`);
      setOlder({ messages: [...page.messages, ...messages], hasMore: page.hasMore });
    });

  async function send(event: FormEvent) {
    event.preventDefault();
    if (!text.trim()) return;
    const ok = await run(async () => {
      await api(`/groups/${groupId}/messages`, { method: "POST", body: { text } });
      await load();
    });
    if (ok) setText("");
  }

  const remove = (message: ChatMessage) =>
    run(async () => {
      await api(`/groups/${groupId}/messages/${message.id}`, { method: "DELETE" });
      setOlder((o) => o && { ...o, messages: o.messages.filter((m) => m.id !== message.id) });
      await load();
    });

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">Chat</h2>
      <div className="rounded-xl border-[2.5px] border-ink bg-white">
        <ol ref={listRef} tabIndex={0} aria-label="Messages" className="flex max-h-96 min-h-24 flex-col gap-4 overflow-y-auto p-4 focus-visible:outline-3 focus-visible:outline-cobalt">
          {hasMore && (
            <li className="text-center">
              <button onClick={loadOlder} disabled={busy} className={smallButton}>Show earlier messages</button>
            </li>
          )}
          {newest && messages.length === 0 && <li className="text-zinc-600">No messages yet. Say hello.</li>}
          {messages.map((m) => (
            <li key={m.id} className="flex gap-3">
              <Avatar user={m.author} />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
                  <span className="font-semibold">{m.mine ? "You" : m.author.name}</span>
                  <time dateTime={m.createdAt} className="text-xs text-zinc-600">{timeFormat.format(new Date(m.createdAt))}</time>
                  {m.canDelete && (
                    <button
                      onClick={() => window.confirm("Delete this message?") && remove(m)}
                      disabled={busy}
                      aria-label={`Delete message: ${m.text.slice(0, 40)}`}
                      className="ml-auto min-h-6 px-1 text-xs text-red-800 underline"
                    >
                      Delete
                    </button>
                  )}
                </p>
                {/* React shows the text as text, so HTML typed by a member never runs. */}
                <p className="break-words whitespace-pre-line">{m.text}</p>
              </div>
            </li>
          ))}
        </ol>
        <form onSubmit={send} className="flex gap-2 border-t-2 border-ink p-3">
          <label htmlFor="message" className="sr-only">Your message</label>
          <input id="message" value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} autoComplete="off" placeholder="Write a message" className={inputClass} />
          <button type="submit" disabled={busy || !text.trim()} className="rounded-md border-2 border-ink bg-cobalt px-4 font-semibold text-white disabled:opacity-60">Send</button>
        </form>
      </div>
      {(error || loadError) && <p role="alert" className="text-sm text-red-800">{error ?? loadError}</p>}
    </section>
  );
}
