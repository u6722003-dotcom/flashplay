import { Router } from "express";
import { isDbConnected } from "../db/connect.js";

export const healthRouter = Router();

// GET /api/health: used by the client, by tests and later by the hosting platform
// to check that the API is running and can reach the database.
healthRouter.get("/", (_req, res) => {
  if (isDbConnected()) {
    res.json({ ok: true, db: "up" });
  } else {
    res.status(503).json({ ok: false, db: "down" });
  }
});
