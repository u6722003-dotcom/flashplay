// Fill in the blanks: turns a card into a sentence with one missing word, and checks what
// the student typed. No AI call: everything comes from the card itself.

export type Blank = { text: string; answer: string };

const GAP = "_____";
const WORD = /[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N}'’-]*/gu;
const MIN_WORD = 4; // shorter words ("the", "is") make poor blanks
const MAX_ANSWER = 30; // nobody wants to type more than this
const FILLER = new Set(
  "about above after again against also because been before being below between both could during each every from have into more most only other over same should some such than that their them then there these they this those through under until used uses using very were what when where which while whose will with within without would your".split(" "),
);

const lower = (s: string) => s.toLowerCase();
const words = (s: string) => s.match(WORD) ?? [];

// Position of `part` in `text` as a whole word or phrase (not inside a longer word), or -1.
function findWhole(text: string, part: string): number {
  const isWordChar = (c: string | undefined) => c !== undefined && /[\p{L}\p{M}\p{N}]/u.test(c);
  let at = lower(text).indexOf(lower(part));
  while (at >= 0) {
    if (!isWordChar(text[at - 1]) && !isWordChar(text[at + part.length])) return at;
    at = lower(text).indexOf(lower(part), at + 1);
  }
  return -1;
}

// Returns null when the card has no good word to hide; such cards are skipped.
export function makeBlank(card: { question: string; answer: string; sourceExcerpt: string }): Blank | null {
  const answer = card.answer.trim().replace(/[.!?]+$/, "");

  // 1. Best case: a short answer that appears in the sentence quoted from the material.
  if (answer.length <= MAX_ANSWER && words(answer).length <= 3 && words(card.sourceExcerpt).length > words(answer).length + 2) {
    const at = findWhole(card.sourceExcerpt, answer);
    if (at >= 0) {
      return {
        text: card.sourceExcerpt.slice(0, at) + GAP + card.sourceExcerpt.slice(at + answer.length),
        answer: card.sourceExcerpt.slice(at, at + answer.length),
      };
    }
  }

  // 2. Otherwise hide the longest useful word of the answer, unless the question gives it away.
  const inQuestion = new Set(words(card.question).map(lower));
  const candidates = words(answer)
    .filter((w) => w.length >= MIN_WORD && w.length <= MAX_ANSWER && !FILLER.has(lower(w)) && !inQuestion.has(lower(w)))
    .sort((a, b) => b.length - a.length);
  if (candidates.length > 0) {
    const at = findWhole(answer, candidates[0]);
    return { text: answer.slice(0, at) + GAP + answer.slice(at + candidates[0].length), answer: candidates[0] };
  }

  // 3. Very short answers ("ATP", "42"): the whole answer is the blank.
  return answer.length <= MAX_ANSWER && words(answer).length === 1 ? { text: GAP, answer } : null;
}

// Same word whatever the case, accents, punctuation or spacing.
export function normalizeTyped(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "") // accents on Latin letters: "é" -> "e"
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
}

// True when a and b differ by at most one typo: a wrong, missing or extra letter, or two swapped.
export function withinOneTypo(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const swapped = a.length === b.length && a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
  return swapped || a.slice(i + 1) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) || a.slice(i) === b.slice(i + 1);
}

// `notThese` are the card's wrong options: a real but wrong term is never taken for a typo.
export function checkTyped(typed: string, answer: string, notThese: string[] = []): boolean {
  const given = normalizeTyped(typed);
  const right = normalizeTyped(answer);
  if (!given) return false;
  if (given === right) return true;
  if (right.length < 5 || /\d/.test(right)) return false; // short words and numbers must be exact
  if (notThese.some((o) => normalizeTyped(o) === given)) return false;
  return withinOneTypo(given, right);
}
