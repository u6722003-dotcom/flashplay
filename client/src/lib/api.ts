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

export const errorText = (err: unknown, fallback = "Something went wrong") => (err instanceof ApiError ? err.message : fallback);

export type AvatarColor = "cobalt" | "banana" | "green" | "red" | "purple" | "teal";
// What users see of each other. The e-mail address is only in User, your own account.
export type UserCard = { id: string; name: string; username: string; avatarColor: AvatarColor };
export type User = UserCard & {
  bio: string;
  email: string;
  emailVerified: boolean;
  hasPassword: boolean;
  hasGoogle: boolean;
  points: number;
};
export type Notifications = { requests: number; challenges: number };

export type Relation = "self" | "friend" | "incoming" | "outgoing" | "none";
export type FoundUser = UserCard & { relation: Relation };
export type FriendList = { friends: UserCard[]; incoming: UserCard[]; outgoing: UserCard[] };
export type UserPage = UserCard & {
  bio: string;
  points: number;
  quizzes: number;
  memberSince: string;
  relation: Relation;
  groups: { id: string; name: string; course: string }[];
};

export type GroupSummary = { id: string; name: string; course: string; members: number; decks: number; isOwner: boolean };
export type GroupDetail = {
  id: string;
  name: string;
  course: string;
  isOwner: boolean;
  members: (UserCard & { points: number; weekPoints: number; isOwner: boolean })[]; // already ranked
  decks: { id: string; title: string; cardCount: number; sharedBy: string; canRemove: boolean }[];
};
export type ChatMessage = { id: string; text: string; createdAt: string; author: UserCard; mine: boolean; canDelete: boolean };

export type GameMode = "choice" | "blank" | "match";
export const GAME_LABEL: Record<GameMode, string> = {
  choice: "Multiple choice",
  blank: "Fill in the blanks",
  match: "Column matching",
};

export type Challenge = {
  id: string;
  deckId: string;
  deckTitle: string;
  groupName: string | null;
  mode: GameMode;
  total: number;
  creator: UserCard;
  createdAt: string;
  expiresAt: string;
  over: boolean;
  myStatus: "invited" | "playing" | "finished" | "declined";
  myAttemptId: string | null;
  players: (UserCard & {
    isMe: boolean;
    status: "invited" | "playing" | "finished" | "declined";
    result: { rank: number; score: number; points: number; timeMs: number } | null; // null = not visible yet
  })[];
};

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
  documentId: string | null; // null on a deck somebody shared with you
  title: string;
  status: "generating" | "ready" | "failed";
  error: string | null;
  settings: { count: 10 | 20 | 30; difficulty: "easy" | "mixed" | "hard" };
  cardCount: number;
  bestScore: number | null;
  createdAt: string;
};
// GET /decks/:id also says whose deck it is.
export type OpenDeck = Deck & { isOwner: boolean; ownerName: string | null };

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

// options: choice and match; text and letters: fill in the blanks; board: match
export type QuizQuestion = { cardId: string; question: string; options?: string[]; text?: string; letters?: number; board?: number };
export type QuizStart = {
  attemptId: string;
  deckTitle: string;
  mode: GameMode;
  total: number;
  answered: number; // more than 0 when a challenge is continued after a refresh
  points: number;
  used: { board: number; index: number }[]; // match: answers already used up
  questions: QuizQuestion[]; // only the ones still to answer
};
export type AnswerFeedback = {
  correct: boolean;
  correctIndex: number;
  answer: string;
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
  mode: GameMode;
  challengeId: string | null;
  canOpenDeck: boolean;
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
  history: { attemptId: string; deckId: string; deckTitle: string; mode: GameMode; score: number; total: number; percentage: number; points: number; finishedAt: string }[];
  perDeck: { deckId: string; title: string; quizzes: number; bestScore: number | null; lastPlayedAt: string }[];
};
