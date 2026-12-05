import { Schema, model, Types, type InferSchemaType, type HydratedDocument } from "mongoose";
import { stripMarkers } from "../../services/extraction/index.js";

export const FILE_TYPES = ["pdf", "docx", "pptx", "txt", "md"] as const;
export type FileType = (typeof FILE_TYPES)[number];

// The extracted text of an upload. The original file itself is never stored.
const documentSchema = new Schema(
  {
    userId: { type: Types.ObjectId, ref: "User", required: true },
    originalName: { type: String, required: true, maxlength: 255 },
    fileType: { type: String, enum: FILE_TYPES, required: true },
    sizeBytes: { type: Number, required: true },
    units: { type: Number, required: true }, // pages (PDF) or slides (PPTX); 1 otherwise
    text: { type: String, required: true },
    truncated: { type: Boolean, default: false },
  },
  { timestamps: true },
);
documentSchema.index({ userId: 1, createdAt: -1 });

export type DocumentRecord = InferSchemaType<typeof documentSchema>;
export type DocumentDoc = HydratedDocument<DocumentRecord>;
export const DocumentModel = model("Document", documentSchema);

// What the API returns: a short preview instead of the whole text.
export function toDocumentSummary(doc: DocumentDoc) {
  return {
    id: doc.id as string,
    originalName: doc.originalName,
    fileType: doc.fileType,
    units: doc.units,
    chars: doc.text.length,
    truncated: doc.truncated,
    preview: stripMarkers(doc.text.slice(0, 600)).slice(0, 400),
    createdAt: doc.createdAt,
  };
}
