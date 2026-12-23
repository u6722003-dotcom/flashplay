"use client";

import { useState, type FormEvent } from "react";
import { api, type AvatarColor, type User } from "@/lib/api";
import { useAction } from "@/lib/useApi";
import { Avatar, AVATAR_CLASS } from "./Avatar";
import { ConfirmEmailNotice } from "./ConfirmEmailNotice";
import { Loading } from "./PageStatus";
import { inputClass } from "./styles";
import { useRefreshUser, useUser } from "./UserProvider";

// /profile: public details, and the password.
export function ProfileView() {
  const user = useUser();
  if (!user) return <Loading />;
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-8">
      <h1 className="text-2xl font-bold">Your profile</h1>
      <ConfirmEmailNotice />
      <ProfileForm user={user} />
      <PasswordForm user={user} />
    </div>
  );
}

function ProfileForm({ user }: { user: User }) {
  const refresh = useRefreshUser();
  const { busy, error, run } = useAction();
  const [name, setName] = useState(user.name);
  const [color, setColor] = useState<AvatarColor>(user.avatarColor);
  const [saved, setSaved] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaved(false);
    const form = new FormData(event.currentTarget);
    const body = { name, username: form.get("username"), bio: form.get("bio"), avatarColor: color };
    const ok = await run(async () => {
      await api("/users/me", { method: "PATCH", body });
      await refresh();
    });
    setSaved(ok);
  }

  return (
    <form onSubmit={save} onChange={() => setSaved(false)} className="flex flex-col gap-4 rounded-xl border-[2.5px] border-ink p-5">
      <div className="flex items-center gap-4">
        <Avatar user={{ name: name || "?", avatarColor: color }} large />
        <fieldset>
          <legend className="mb-1 text-sm font-medium">Avatar colour</legend>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(AVATAR_CLASS) as AvatarColor[]).map((c) => (
              <label key={c} className={`grid size-9 cursor-pointer place-items-center rounded-full border-2 border-ink has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-cobalt ${AVATAR_CLASS[c]}`}>
                <input type="radio" name="color" value={c} checked={color === c} onChange={() => setColor(c)} className="sr-only" />
                <span className="sr-only">{c}</span>
                {color === c && <span aria-hidden="true" className="font-bold">✓</span>}
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="name" className="text-sm font-medium">Name</label>
        <input id="name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={50} autoComplete="name" className={inputClass} />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="username" className="text-sm font-medium">Username</label>
        <input id="username" name="username" defaultValue={user.username} required minLength={3} maxLength={20} pattern="[A-Za-z0-9_]+" autoCapitalize="none" spellCheck={false} aria-describedby="username-hint" className={inputClass} />
        <p id="username-hint" className="text-sm text-zinc-600">Friends find you by this. 3-20 letters, numbers or _.</p>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="bio" className="text-sm font-medium">About you (optional)</label>
        <textarea id="bio" name="bio" defaultValue={user.bio} maxLength={160} rows={2} aria-describedby="bio-hint" className={inputClass} />
        <p id="bio-hint" className="text-sm text-zinc-600">Friends and group members can see this. At most 160 characters.</p>
      </div>
      <p className="text-sm text-zinc-600">
        E-mail: <span className="font-medium text-ink">{user.email}</span> · only you can see it{user.hasGoogle && " · linked to Google"}
      </p>
      {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
      <div className="flex items-center gap-4">
        <button type="submit" disabled={busy} className="chunky bg-cobalt text-white">{busy ? "Saving…" : "Save profile"}</button>
        <span role="status" className="text-sm font-medium text-green-800">{saved && "Saved"}</span>
      </div>
    </form>
  );
}

function PasswordForm({ user }: { user: User }) {
  const refresh = useRefreshUser();
  const { busy, error, run } = useAction();
  const [mismatch, setMismatch] = useState(false);
  const [saved, setSaved] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    setSaved(false);
    const different = form.get("new") !== form.get("repeat");
    setMismatch(different);
    if (different) return;
    const body = { currentPassword: form.get("current") ?? undefined, newPassword: form.get("new") };
    const ok = await run(async () => {
      await api("/auth/password", { method: "PUT", body });
      await refresh();
    });
    if (ok) {
      element.reset();
      setSaved(true);
    }
  }

  const field = (id: string, label: string, autoComplete: string, min?: number) => (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      <input id={id} name={id} type="password" required minLength={min} maxLength={72} autoComplete={autoComplete} className={inputClass} />
    </div>
  );

  return (
    <form onSubmit={save} className="flex flex-col gap-4 rounded-xl border-2 border-zinc-300 p-5">
      <div>
        <h2 className="text-lg font-semibold">{user.hasPassword ? "Change password" : "Set a password"}</h2>
        <p className="text-sm text-zinc-600">
          {user.hasPassword ? "This logs you out on all your other devices." : "You log in with Google. With a password you can also log in with your e-mail."}
        </p>
      </div>
      {user.hasPassword && field("current", "Current password", "current-password")}
      {field("new", "New password (at least 8 characters)", "new-password", 8)}
      {field("repeat", "Repeat the new password", "new-password", 8)}
      {(mismatch || error) && <p role="alert" className="text-sm text-red-800">{mismatch ? "The two new passwords are not the same." : error}</p>}
      <div className="flex items-center gap-4">
        <button type="submit" disabled={busy} className="chunky bg-paper">{busy ? "Saving…" : user.hasPassword ? "Change password" : "Set password"}</button>
        <span role="status" className="text-sm font-medium text-green-800">{saved && "Password saved"}</span>
      </div>
    </form>
  );
}
