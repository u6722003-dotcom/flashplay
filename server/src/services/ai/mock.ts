import type { AiProvider, GenerateRequest } from "./schema.js";

// Offline stand-in for the AI, used by tests, UI work and as the backup for the live demo.
// It builds fill-in-the-blank cards from the document's own sentences, so the cards always
// match the uploaded material and pass the same validation as real AI output.

const STOPWORDS = new Set(
  "about above after again against because before being below between both could during each further having other should their there these those through under until which while would where whose within without".split(" "),
);

type Sentence = { text: string; location: string };

function splitSentences(text: string): Sentence[] {
  const sentences: Sentence[] = [];
  let location = "";
  for (const block of text.split(/\n{2,}/)) {
    const marker = block.match(/^\[((?:page|slide) \d+)\]\n?/);
    if (marker) location = marker[1];
    const body = block.replace(/^\[(?:page|slide) \d+\]\n?/, "").replace(/\n/g, " ");
    for (const s of body.match(/[^.!?]+[.!?]/g) ?? []) {
      const sentence = s.trim();
      const words = sentence.split(/\s+/).length;
      if (words >= 8 && words <= 45 && sentence.length <= 280) sentences.push({ text: sentence, location });
    }
  }
  return sentences;
}

// Longest "content" word: at least 5 letters and not a common filler word.
function keyWords(sentence: string): string[] {
  return [...new Set(sentence.match(/\p{L}[\p{L}-]{4,}/gu) ?? [])]
    .filter((w) => !STOPWORDS.has(w.toLowerCase()))
    .sort((a, b) => b.length - a.length);
}

export function createMockProvider(delayMs = 800): AiProvider {
  return {
    name: "mock",
    async generate({ text, count }: GenerateRequest) {
      if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
      const sentences = splitSentences(text);
      const vocabulary = [...new Set(sentences.flatMap((s) => keyWords(s.text)))];

      const items = [];
      for (const [i, sentence] of sentences.entries()) {
        if (items.length >= count) break;
        const answer = keyWords(sentence.text)[0];
        if (!answer) continue;
        // Distractors: other key words from the document, closest in length to the answer.
        const distractors = vocabulary
          .filter((w) => w.toLowerCase() !== answer.toLowerCase())
          .sort((a, b) => Math.abs(a.length - answer.length) - Math.abs(b.length - answer.length) || (a > b ? 1 : -1))
          .slice(i % 3, (i % 3) + 3);
        if (distractors.length < 3) continue;
        items.push({
          question: `Fill in the blank: ${sentence.text.replace(answer, "_____")}`,
          answer,
          distractors,
          explanation: `The material says: "${sentence.text}"`,
          sourceExcerpt: sentence.text,
          sourceLocation: sentence.location,
          difficulty: "medium",
        });
      }
      return { items };
    },
  };
}
