"use client";

import { useEffect, useState } from "react";

type Status = "checking" | "ok" | "db-down" | "api-down";

const labels: Record<Status, string> = {
  checking: "Checking the API…",
  ok: "API and database are running",
  "db-down": "API is running, but the database is not reachable",
  "api-down": "API is not reachable. Is the server running (npm run dev in server/)?",
};

// Calls GET /api/health (through the Next.js rewrite) and shows the result.
export function ApiStatus() {
  const [status, setStatus] = useState<Status>("checking");

  useEffect(() => {
    fetch("/api/health")
      .then((res) => setStatus(res.ok ? "ok" : res.status === 503 ? "db-down" : "api-down"))
      .catch(() => setStatus("api-down"));
  }, []);

  const color = status === "ok" ? "bg-green-600" : status === "checking" ? "bg-zinc-400" : "bg-red-600";

  return (
    <p role="status" className="flex items-center gap-2 text-sm text-zinc-700">
      <span aria-hidden="true" className={`inline-block h-2.5 w-2.5 rounded-full ${color}`} />
      {labels[status]}
    </p>
  );
}
