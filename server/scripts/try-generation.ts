// Generates cards from a file with the configured AI provider and prints them, with timing.
// Used to check the real AI and to collect numbers for the evaluation chapter.
//   npx tsx --env-file=.env scripts/try-generation.ts <file> [count] [easy|mixed|hard]
// It uses AI_MOCK and GEMINI_* from .env exactly like the server (set AI_MOCK=false for Gemini).
import { readFileSync } from "node:fs";
import path from "node:path";
import { loadEnv } from "../src/config/env.js";
import { createAiProvider } from "../src/services/ai/index.js";
import { generateItems } from "../src/services/ai/generate.js";
import type { Difficulty } from "../src/services/ai/schema.js";
import { extractDocument } from "../src/services/extraction/index.js";

const [file, countArg = "10", difficulty = "mixed"] = process.argv.slice(2);
if (!file) {
  console.error("Usage: tsx --env-file=.env scripts/try-generation.ts <file> [count] [difficulty]");
  process.exit(1);
}

const env = loadEnv();
const provider = createAiProvider(env);
const doc = await extractDocument(path.basename(file), readFileSync(file));
const text = doc.text.slice(0, env.AI_MAX_INPUT_CHARS);

const started = Date.now();
const items = await generateItems(provider, text, Number(countArg), difficulty as Difficulty);
const seconds = ((Date.now() - started) / 1000).toFixed(1);

console.log(`${path.basename(file)} | ${provider.name} | ${doc.fileType}, ${doc.units} unit(s), ${text.length} chars`);
console.log(`${items.length}/${countArg} cards kept after validation, ${seconds} s\n`);
for (const [i, item] of items.entries()) {
  console.log(`${i + 1}. [${item.difficulty}] ${item.question}`);
  console.log(`   A: ${item.answer}   |   wrong: ${item.distractors.join(" / ")}`);
  console.log(`   source (${item.sourceLocation || "-"}): ${item.sourceExcerpt}\n`);
}
