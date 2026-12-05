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

export type Deck = {
  id: string;
  documentId: string;
  title: string;
  status: "generating" | "ready" | "failed";
  error: string | null;
  settings: { count: 10 | 20 | 30; difficulty: "easy" | "mixed" | "hard" };
  cardCount: number;
  bestScore: number | null;
  createdAt: string;
};

export type Card = {
  id: string;
  deckId: string;
  question: string;
  answer: string;
  distractors: string[];
  explanation: string;
  sourceExcerpt: string;
  sourceLocation: string;
  difficulty: "easy" | "medium" | "hard";
  edited: boolean;
};

export type DeckProgress = { studied: number; needsReview: number };

export type QuizQuestion = { cardId: string; question: string; options: string[] };
export type QuizStart = { attemptId: string; deckTitle: string; questions: QuizQuestion[] };
export type AnswerFeedback = {
  correct: boolean;
  correctIndex: number;
  explanation: string;
  sourceExcerpt: string;
  sourceLocation: string;
  points: number;
  streak: number;
};
export type QuizResult = {
  attemptId: string;
  deckId: string;
  deckTitle: string;
  score: number;
  total: number;
  percentage: number;
  points: number;
  finishedAt: string;
  wrong: {
    question: string;
    yourAnswer: string | null;
    answer: string;
    explanation: string;
    sourceExcerpt: string;
    sourceLocation: string;
  }[];
};

export type ReviewCard = Card & { deckTitle: string };

export type UserStats = {
  points: number;
  quizzes: number;
  accuracy: number | null; // percentage of quiz questions answered right; null before the first quiz
  toReview: number;
  history: { attemptId: string; deckId: string; deckTitle: string; score: number; total: number; percentage: number; points: number; finishedAt: string }[];
  perDeck: { deckId: string; title: string; quizzes: number; bestScore: number | null; lastPlayedAt: string }[];
};
