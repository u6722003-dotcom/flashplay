import { describe, expect, it } from "vitest";
import { cleanItems, generateItems, splitIntoChunks } from "../src/services/ai/generate.js";
import { createMockProvider } from "../src/services/ai/mock.js";
import type { AiProvider } from "../src/services/ai/schema.js";
import { LECTURE_NOTES } from "./fixtures/lecture-notes.js";

const good = {
  question: "What does osmosis move through a membrane?",
  answer: "Water molecules",
  distractors: ["Glucose", "Proteins", "Enzymes"],
  explanation: "Osmosis is the diffusion of water.",
  sourceExcerpt: "Osmosis is the diffusion of water molecules through a partially permeable membrane.",
  sourceLocation: "page 1",
  difficulty: "easy",
};

describe("cleanItems", () => {
  it("keeps a valid, grounded item", () => {
    expect(cleanItems([good], LECTURE_NOTES)).toHaveLength(1);
  });

  it("drops invalid, inconsistent, duplicate and invented items", () => {
    const items = [
      good,
      { ...good, question: "  What does OSMOSIS move through a membrane??  " }, // duplicate question
      { ...good, question: "Which answer is also wrong?", distractors: ["Water molecules", "A", "B"] }, // answer is a distractor
      { ...good, question: "Which option repeats?", distractors: ["Glucose", "glucose", "Fat"] }, // repeated distractor
      { ...good, question: "Who invented cells?", sourceExcerpt: "Cells were invented in 1850 by a professor." }, // not in the text
      { ...good, distractors: ["only two", "items"] }, // wrong shape
      "not even an object",
    ];
    expect(cleanItems(items, LECTURE_NOTES).map((i) => i.question)).toEqual([good.question]);
  });
});

describe("splitIntoChunks", () => {
  it("keeps short text in one chunk", () => {
    expect(splitIntoChunks(LECTURE_NOTES)).toEqual([LECTURE_NOTES]);
  });

  it("splits long text into at most 4 chunks that keep their page marker", () => {
    const longText = Array.from({ length: 40 }, (_, i) => `[page ${i + 1}]\n${"word ".repeat(400)}`).join("\n\n");
    const chunks = splitIntoChunks(longText);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.length).toBeLessThanOrEqual(4);
    for (const chunk of chunks) expect(chunk).toMatch(/^\[page \d+\]/);
  });
});

describe("generateItems", () => {
  it("retries once when the AI reply is invalid", async () => {
    let calls = 0;
    const flaky: AiProvider = {
      name: "flaky",
      generate: async () => (++calls === 1 ? { wrong: "shape" } : { items: [good] }),
    };
    const items = await generateItems(flaky, LECTURE_NOTES, 10, "mixed");
    expect(calls).toBe(2);
    expect(items).toHaveLength(1);
  });

  it("fails with AiProviderError after two invalid replies", async () => {
    const broken: AiProvider = { name: "broken", generate: async () => "not json" };
    await expect(generateItems(broken, LECTURE_NOTES, 10, "mixed")).rejects.toThrow("invalid response twice");
  });

  it("the mock builds valid, grounded cards from the document itself", async () => {
    const items = await generateItems(createMockProvider(0), LECTURE_NOTES, 10, "mixed");
    expect(items).toHaveLength(10);
    for (const item of items) {
      expect(item.question).toContain("_____");
      expect(LECTURE_NOTES).toContain(item.sourceExcerpt);
      expect(item.distractors).not.toContain(item.answer);
      expect(item.sourceLocation).toMatch(/^page [12]$/);
    }
  });
});
