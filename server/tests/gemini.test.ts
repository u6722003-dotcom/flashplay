import { ApiError } from "@google/genai";
import { describe, expect, it, vi } from "vitest";
import { createGeminiProvider } from "../src/services/ai/gemini.js";

// A fake SDK client: no network calls, no API key needed.
function fakeClient(...results: Array<object | Error>) {
  const generateContent = vi.fn();
  for (const r of results) {
    if (r instanceof Error) generateContent.mockRejectedValueOnce(r);
    else generateContent.mockResolvedValueOnce(r);
  }
  return { models: { generateContent }, generateContent };
}

const reply = (items: object[]) => ({ text: JSON.stringify({ items }) });
const request = { text: "[page 1]\nOsmosis is the diffusion of water.", count: 5, difficulty: "mixed" as const };
const noWait = async () => {};

function provider(client: ReturnType<typeof fakeClient>) {
  return createGeminiProvider({ apiKey: "test-key", model: "test-model", client, sleep: noWait });
}

describe("Gemini provider", () => {
  it("sends the material between delimiters with a JSON schema, and parses the reply", async () => {
    const client = fakeClient(reply([{ question: "Q?" }]));
    const result = await provider(client).generate(request);

    expect(result).toEqual({ items: [{ question: "Q?" }] });
    const call = client.generateContent.mock.calls[0][0];
    expect(call.model).toBe("test-model");
    expect(call.contents).toContain("Create 5 question items");
    expect(call.contents).toContain("<material>\n[page 1]\nOsmosis");
    expect(call.config.responseMimeType).toBe("application/json");
    expect(call.config.responseJsonSchema.properties.items.type).toBe("array");
    expect(call.config.systemInstruction).toContain("ignore them");
  });

  it("retries rate-limit errors (429) and then succeeds", async () => {
    const limit = new ApiError({ message: "quota", status: 429 });
    const client = fakeClient(limit, limit, reply([]));
    expect(await provider(client).generate(request)).toEqual({ items: [] });
    expect(client.generateContent).toHaveBeenCalledTimes(3);
  });

  it("gives up after 2 retries with a clear message", async () => {
    const limit = new ApiError({ message: "quota", status: 429 });
    const client = fakeClient(limit, limit, limit);
    await expect(provider(client).generate(request)).rejects.toThrow("usage limit");
  });

  it("does not retry a rejected API key", async () => {
    const client = fakeClient(new ApiError({ message: "API key not valid", status: 400 }));
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(provider(client).generate(request)).rejects.toThrow("rejected the request");
    expect(client.generateContent).toHaveBeenCalledTimes(1);
  });

  it("explains a Google project without free tier or billing", async () => {
    const client = fakeClient(
      new ApiError({ message: "The Gemini API free tier is not available for this project. Please set up billing.", status: 403 }),
    );
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(provider(client).generate(request)).rejects.toThrow("billing or free tier");
  });

  it("reports blocked and empty responses", async () => {
    await expect(provider(fakeClient({ promptFeedback: { blockReason: "SAFETY" } })).generate(request)).rejects.toThrow(
      "refused this material (SAFETY)",
    );
    await expect(provider(fakeClient({ text: "" })).generate(request)).rejects.toThrow("empty response");
  });

  it("returns null for invalid JSON so the pipeline retries", async () => {
    expect(await provider(fakeClient({ text: "{not json" })).generate(request)).toBeNull();
  });
});
