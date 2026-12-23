"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, errorText } from "@/lib/api";
import { Loading } from "./PageStatus";

// The page behind the link in the welcome e-mail: hands the token to the API.
export function VerifyEmail() {
  const token = useSearchParams().get("token");
  const [state, setState] = useState<"working" | "done" | string>("working");

  useEffect(() => {
    if (!token) return;
    api("/auth/verify-email", { method: "POST", body: { token } })
      .then(() => setState("done"))
      .catch((err) => setState(errorText(err)));
  }, [token]);

  if (token && state === "working") return <Loading label="Confirming your e-mail…" />;
  return (
    <div className="flex flex-col items-start gap-4">
      {state === "done" ? (
        <p role="status" className="font-medium text-green-800">Your e-mail is confirmed. You can add friends now.</p>
      ) : (
        <p role="alert" className="text-red-800">{token ? state : "This link is not complete. Open it from the e-mail again."}</p>
      )}
      <Link href={state === "done" ? "/friends" : "/profile"} className="chunky inline-flex items-center bg-cobalt text-white">
        {state === "done" ? "Find friends" : "Go to your profile"}
      </Link>
    </div>
  );
}
