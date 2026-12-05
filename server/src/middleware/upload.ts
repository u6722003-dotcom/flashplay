import multer from "multer";
import type { RequestHandler } from "express";
import { HttpError } from "../lib/httpError.js";

// Accepts one file in the form field "file", kept in memory only (never written to disk).
export function singleUpload(maxMb: number): RequestHandler {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: Math.floor(maxMb * 1024 * 1024), files: 1 },
  }).single("file");

  return (req, res, next) => {
    upload(req, res, (err: unknown) => {
      if (err instanceof multer.MulterError) {
        if (err.code === "LIMIT_FILE_SIZE") {
          return next(new HttpError(413, "FILE_TOO_LARGE", `The file is larger than ${maxMb} MB.`));
        }
        return next(new HttpError(400, "VALIDATION_ERROR", `Upload error: ${err.message}`));
      }
      if (err) return next(err);
      if (!req.file) {
        return next(new HttpError(400, "VALIDATION_ERROR", 'No file received (form field "file").'));
      }
      next();
    });
  };
}
