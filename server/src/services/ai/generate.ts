import { aiItemSchema, aiResponseSchema, AiProviderError, type AiItem, type AiProvider, type Difficulty } from "./schema.js";

const MAX_CHUNK_CHARS = 15000;
const MAX_CHUNKS = 4; // hard cap on AI calls per generation (free-tier quota)

// Lowercase, no punctuation, single spaces: used to compare texts loosely.
export function normalize(s: string): string {
  return s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

// Splits long text into at most MAX_CHUNKS pieces at paragraph boundaries.
export function splitIntoChunks(text: string): string[] {
  const size = Math.max(MAX_CHUNK_CHARS, Math.ceil(text.length / MAX_CHUNKS));
  const chunks: string[] = [];
  let current = "";
  let lastMarker = "";
  for (const para of text.split(/\n{2,}/)) {
    const marker = para.match(/^\[(?:page|slide) \d+\]/)?.[0];
    if (marker) lastMarker = marker;
    if (current && current.length + para.length + 2 > size) {
      chunks.push(current);
      // a chunk that starts mid-page still says which page it is on
      current = marker ? "" : lastMarker ? `${lastMarker}\n` : "";
    }
    current += (current && !current.endsWith("\n") ? "\n\n" : "") + para;
  }
  if (current.trim()) chunks.push(current);
  return chunks.slice(0, MAX_CHUNKS);
}

// Checks every item and removes the bad ones (docs/ai-pipeline.md, section 5).
export function cleanItems(raw: unknown[], documentText: string): AiItem[] {
  const doc = normalize(documentText);
  const seenQuestions = new Set<string>();
  const result: AiItem[] = [];
  for (const candidate of raw) {
    const parsed = aiItemSchema.safeParse(candidate);
    if (!parsed.success) continue;
    const item = parsed.data;
    const answer = normalize(item.answer);
    const distractors = item.distractors.map(normalize);
    if (distractors.includes(answer) || new Set(distractors).size !== 3) continue; // answer among wrong options, or repeats
    const question = normalize(item.question);
    if (seenQuestions.has(question)) continue; // duplicate question
    // Grounding check: the quoted excerpt must really be in the document, which catches invented answers.
    if (item.sourceExcerpt && !doc.includes(normalize(item.sourceExcerpt))) continue;
    seenQuestions.add(question);
    result.push(item);
  }
  return result;
}

// Asks the provider once per chunk; an invalid reply is retried once.
async function generateChunk(provider: AiProvider, text: string, count: number, difficulty: Difficulty) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    const reply = await provider.generate({ text, count, difficulty });
    const parsed = aiResponseSchema.safeParse(reply);
    if (parsed.success) {
      const items = cleanItems(parsed.data.items, text);
      if (items.length > 0 || attempt === 2) return items;
    }
  }
  throw new AiProviderError("The AI returned an invalid response twice");
}

export async function generateItems(
  provider: AiProvider,
  documentText: string,
  count: number,
  difficulty: Difficulty,
): Promise<AiItem[]> {
  const chunks = splitIntoChunks(documentText);
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  // Each chunk gets its share of the cards (by length), plus 25% extra to survive the clean-up.
  const results = await Promise.all(
    chunks.map((chunk) => {
      const share = Math.max(1, Math.ceil(((count * chunk.length) / total) * 1.25));
      return generateChunk(provider, chunk, share, difficulty);
    }),
  );
  // Merge, drop duplicates across chunks, keep the requested number.
  return cleanItems(results.flat(), documentText).slice(0, count);
}
