// Small wrapper around fetch for calls to our API (/api/... goes through the Next.js rewrite).
// It sends cookies, parses JSON and turns the API's error format into an ApiError.

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export async function api<T>(
  path: string,
  options: { method?: string; body?: unknown; form?: FormData } = {},
): Promise<T> {
  let res: Response;
  const json = options.body !== undefined;
  try {
    res = await fetch(`/api${path}`, {
      method: options.method ?? "GET",
      // For FormData the browser sets the multipart Content-Type (with its boundary) itself.
      headers: json ? { "Content-Type": "application/json" } : undefined,
      body: options.form ?? (json ? JSON.stringify(options.body) : undefined),
      credentials: "same-origin",
    });
  } catch {
    throw new ApiError(0, "NETWORK", "Cannot reach the server. Check your connection and try again.");
  }

  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const error = data?.error;
    throw new ApiError(res.status, error?.code ?? "INTERNAL", error?.message ?? "Something went wrong");
  }
  return data as T;
}

export type User = { id: string; name: string; email: string; points: number };

export type DocumentSummary = {
  id: string;
  originalName: string;
  fileType: "pdf" | "docx" | "pptx" | "txt" | "md";
  units: number;
  chars: number;
  truncated: boolean;
  preview: string;
  createdAt: string;
};
