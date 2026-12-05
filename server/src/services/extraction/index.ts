import path from "node:path";
import JSZip from "jszip";
import mammoth from "mammoth";
import { extractText as extractPdfText, getDocumentProxy } from "unpdf";
import type { FileType } from "../../db/models/Document.js";
import { HttpError } from "../../lib/httpError.js";
import { cleanText } from "./clean.js";

export type Extracted = { fileType: FileType; units: number; text: string };

const MAX_PDF_PAGES = 300;
const MAX_UNZIPPED_BYTES = 100 * 1024 * 1024; // protects against "zip bombs"
const MIN_CHARS = 200; // less than this is not enough to make cards from
const MIN_CHARS_PER_PDF_PAGE = 40; // below this a PDF is probably scanned images

const unsupported = () =>
  new HttpError(415, "UNSUPPORTED_FILE", "Unsupported file type. Upload a PDF, Word (.docx), PowerPoint (.pptx), .txt or .md file.");
const unreadable = (kind: string) =>
  new HttpError(400, "UNSUPPORTED_FILE", `This ${kind} file could not be read. It may be damaged or password-protected.`);

// Decides the type from the extension AND the file's first bytes, so a renamed
// file (for example an .exe called notes.pdf) is rejected.
export function detectFileType(fileName: string, buffer: Buffer): FileType {
  const ext = path.extname(fileName).toLowerCase().slice(1);
  const isZip = buffer.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04])); // "PK.."
  if (ext === "pdf" && buffer.subarray(0, 5).toString("latin1") === "%PDF-") return "pdf";
  if ((ext === "docx" || ext === "pptx") && isZip) return ext;
  if ((ext === "txt" || ext === "md") && isUtf8Text(buffer)) return ext;
  throw unsupported();
}

function isUtf8Text(buffer: Buffer): boolean {
  if (buffer.includes(0)) return false; // binary files contain zero bytes, text does not
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(buffer);
    return true;
  } catch {
    return false;
  }
}

async function openZip(buffer: Buffer, kind: string): Promise<JSZip> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    throw unreadable(kind);
  }
  // Sizes declared inside the archive (JSZip keeps them in an internal field).
  let total = 0;
  zip.forEach((_name, entry) => {
    total += (entry as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize ?? 0;
  });
  if (total > MAX_UNZIPPED_BYTES) {
    throw new HttpError(413, "FILE_TOO_LARGE", `This ${kind} file is too large once unpacked.`);
  }
  return zip;
}

async function extractPdf(buffer: Buffer) {
  let pdf;
  try {
    pdf = await getDocumentProxy(new Uint8Array(buffer), { maxImageSize: 16_777_216 });
  } catch {
    throw unreadable("PDF");
  }
  if (pdf.numPages > MAX_PDF_PAGES) {
    throw new HttpError(413, "FILE_TOO_LARGE", `PDFs can have at most ${MAX_PDF_PAGES} pages.`);
  }
  const { totalPages, text } = await extractPdfText(pdf, { mergePages: false });
  // "[page N]" markers let the AI say where each answer comes from.
  const pages = (text as string[])
    .map((pageText, i) => ({ n: i + 1, text: cleanText(pageText) }))
    .filter((p) => p.text)
    .map((p) => `[page ${p.n}]\n${p.text}`);
  return { units: totalPages, text: pages.join("\n\n") };
}

async function extractDocx(buffer: Buffer) {
  await openZip(buffer, "Word");
  try {
    const result = await mammoth.extractRawText({ buffer });
    return { units: 1, text: cleanText(result.value) };
  } catch {
    throw unreadable("Word");
  }
}

// A .pptx is a ZIP of XML files; each slide's text is in ppt/slides/slideN.xml inside <a:t> tags.
async function extractPptx(buffer: Buffer) {
  const zip = await openZip(buffer, "PowerPoint");
  const slideFiles = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]));
  if (slideFiles.length === 0) throw unreadable("PowerPoint");

  const slides: string[] = [];
  for (const [i, name] of slideFiles.entries()) {
    const xml = await zip.file(name)!.async("string");
    // Each <a:p> is a paragraph; the <a:t> runs inside it are its text.
    const paragraphs = [...xml.matchAll(/<a:p[ >][\s\S]*?<\/a:p>/g)].map((p) =>
      [...p[0].matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)].map((t) => decodeXml(t[1])).join(""),
    );
    const slideText = cleanText(paragraphs.join("\n"));
    if (slideText) slides.push(`[slide ${i + 1}]\n${slideText}`);
  }
  return { units: slideFiles.length, text: slides.join("\n\n") };
}

function decodeXml(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, "&");
}

// Removes the "[page N]" / "[slide N]" markers, for counting and previews.
export function stripMarkers(text: string): string {
  return text.replace(/^\[(?:page|slide) \d+\]\n?/gm, "");
}

export async function extractDocument(fileName: string, buffer: Buffer): Promise<Extracted> {
  const fileType = detectFileType(fileName, buffer);
  const result =
    fileType === "pdf"
      ? await extractPdf(buffer)
      : fileType === "docx"
        ? await extractDocx(buffer)
        : fileType === "pptx"
          ? await extractPptx(buffer)
          : { units: 1, text: cleanText(buffer.toString("utf8")) };

  const realChars = stripMarkers(result.text).length; // markers do not count as text
  if (fileType === "pdf" && realChars < Math.max(MIN_CHARS, result.units * MIN_CHARS_PER_PDF_PAGE)) {
    throw new HttpError(
      400,
      "EMPTY_DOCUMENT",
      "Almost no text was found in this PDF. Scanned PDFs (pages saved as images) are not supported; use a PDF with selectable text.",
    );
  }
  if (realChars < MIN_CHARS) {
    throw new HttpError(400, "EMPTY_DOCUMENT", "This file has too little text to make flashcards from (at least a short paragraph is needed).");
  }
  return { fileType, ...result };
}
