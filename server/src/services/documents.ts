import { Types } from "mongoose";
import { DocumentModel } from "../db/models/Document.js";
import { extractDocument } from "./extraction/index.js";

// Browsers send non-ASCII file names (Thai, accents) as latin1 bytes; turn them back into UTF-8.
function fixFileName(name: string): string {
  const decoded = Buffer.from(name, "latin1").toString("utf8");
  return (decoded.includes("�") ? name : decoded).slice(0, 255);
}

export async function createDocument(
  userId: string,
  file: { originalname: string; size: number; buffer: Buffer },
  maxChars: number,
) {
  const originalName = fixFileName(file.originalname);
  const extracted = await extractDocument(originalName, file.buffer);
  const truncated = extracted.text.length > maxChars;
  // The file buffer is not saved anywhere; only the text below is kept.
  return DocumentModel.create({
    userId: new Types.ObjectId(userId),
    originalName,
    fileType: extracted.fileType,
    sizeBytes: file.size,
    units: extracted.units,
    text: truncated ? extracted.text.slice(0, maxChars) : extracted.text,
    truncated,
  });
}

// Every lookup includes the owner, so another user's document is simply "not found".
export function listDocuments(userId: string) {
  return DocumentModel.find({ userId }).sort({ createdAt: -1 }).limit(50);
}

export function findDocument(userId: string, id: string) {
  if (!Types.ObjectId.isValid(id)) return null;
  return DocumentModel.findOne({ _id: id, userId });
}
