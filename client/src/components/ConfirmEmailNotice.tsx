"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { useAction } from "@/lib/useApi";
import { smallButton } from "./styles";
import { useUser } from "./UserProvider";

// Shown on the profile and friends pages until the e-mail address is confirmed.
export function ConfirmEmailNotice() {
  const user = useUser();
  const { busy, error, run } = useAction();
  const [sent, setSent] = useState(false);
  if (!user || user.emailVerified) return null;
  return (
    <section className="flex flex-col items-start gap-3 rounded-xl border-2 border-ink bg-banana/40 p-4">
      <p>
        <strong>Confirm your e-mail to add friends.</strong> Open the link we sent to {user.email}. Not there? Check your spam folder.
      </p>
      <button
        onClick={async () => setSent(await run(() => api("/auth/verify-email/resend", { method: "POST" })))}
        disabled={busy}
        className={`${smallButton} bg-white`}
      >
        Send the link again
      </button>
      <p role="status" className="text-sm font-medium empty:hidden">{sent && "Sent. It can take a minute to arrive."}</p>
      {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
    </section>
  );
}
