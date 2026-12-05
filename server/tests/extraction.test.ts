import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cleanText } from "../src/services/extraction/clean.js";
import { extractDocument } from "../src/services/extraction/index.js";

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url));

describe("extractDocument", () => {
  it.each([
    ["sample.pdf", "pdf", 2],
    ["sample.docx", "docx", 1],
    ["sample.pptx", "pptx", 3],
    ["sample.txt", "txt", 1],
    ["sample.md", "md", 1],
  ])("reads %s", async (name, fileType, units) => {
    const result = await extractDocument(name, fixture(name));
    expect(result.fileType).toBe(fileType);
    expect(result.units).toBe(units);
    expect(result.text).toContain("light");
    expect(result.text.length).toBeGreaterThan(200);
  });

  it("marks pages and slides so answers can cite them", async () => {
    const pdf = await extractDocument("sample.pdf", fixture("sample.pdf"));
    const pptx = await extractDocument("sample.pptx", fixture("sample.pptx"));
    expect(pdf.text).toMatch(/^\[page 1\]\n/);
    expect(pdf.text).toContain("\n\n[page 2]\n");
    expect(pptx.text).toContain("[slide 3]\nPhotosynthesis part 3");
  });

  it("keeps PowerPoint slide titles and decodes XML entities", async () => {
    const result = await extractDocument("sample.pptx", fixture("sample.pptx"));
    expect(result.text).toContain("Photosynthesis part 1 & summary");
    expect(result.text).toContain("Calvin cycle");
  });

  it("rejects a scanned PDF with a clear message", async () => {
    await expect(extractDocument("scanned.pdf", fixture("scanned.pdf"))).rejects.toMatchObject({
      status: 400,
      code: "EMPTY_DOCUMENT",
      message: expect.stringContaining("Scanned PDFs"),
    });
  });

  it("rejects a renamed program pretending to be a PDF", async () => {
    await expect(extractDocument("fake.pdf", fixture("fake.pdf"))).rejects.toMatchObject({
      status: 415,
      code: "UNSUPPORTED_FILE",
    });
  });

  it("rejects unsupported extensions", async () => {
    await expect(extractDocument("notes.exe", fixture("sample.txt"))).rejects.toMatchObject({ status: 415 });
  });

  it("rejects files with too little text", async () => {
    await expect(extractDocument("too-short.txt", fixture("too-short.txt"))).rejects.toMatchObject({
      code: "EMPTY_DOCUMENT",
    });
  });
});

describe("cleanText", () => {
  it("joins hyphenated line breaks, collapses spaces and blank lines", () => {
    expect(cleanText("infor-\nmation   is\r\n\n\n\nkey\u0000")).toBe("information is\n\nkey");
  });
});
