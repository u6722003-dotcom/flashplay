import { Router } from "express";
import type { Env } from "../config/env.js";
import { toDocumentSummary } from "../db/models/Document.js";
import { HttpError } from "../lib/httpError.js";
import { requireAuth } from "../middleware/auth.js";
import { singleUpload } from "../middleware/upload.js";
import { createDocument, findDocument, listDocuments } from "../services/documents.js";

export function documentsRouter(env: Env) {
  const router = Router();
  router.use(requireAuth(env.JWT_SECRET));

  // POST /api/documents  (multipart/form-data, field "file")
  router.post("/", singleUpload(env.MAX_UPLOAD_MB), async (req, res) => {
    const doc = await createDocument(req.userId!, req.file!, env.AI_MAX_INPUT_CHARS);
    res.status(201).json({ document: toDocumentSummary(doc) });
  });

  router.get("/", async (req, res) => {
    const docs = await listDocuments(req.userId!);
    res.json({ documents: docs.map(toDocumentSummary) });
  });

  router.get("/:id", async (req, res) => {
    const doc = await findDocument(req.userId!, String(req.params.id));
    if (!doc) throw new HttpError(404, "NOT_FOUND", "Document not found");
    res.json({ document: toDocumentSummary(doc) });
  });

  return router;
}
