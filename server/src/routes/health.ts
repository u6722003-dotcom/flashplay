import { Router } from "express";
import { isDbConnected } from "../db/connect.js";

export const healthRouter = Router();

// GET /api/health: used by the client, by tests and later by the hosting platform
// to check that the API is running and can reach the database.
// `ip` is the caller's own address as the API sees it, to check TRUST_PROXY after deploying.
healthRouter.get("/", (req, res) => {
  if (isDbConnected()) {
    res.json({ ok: true, db: "up", ip: req.ip });
  } else {
    res.status(503).json({ ok: false, db: "down" });
  }
});
