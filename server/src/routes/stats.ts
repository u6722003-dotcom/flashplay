import { Router } from "express";
import type { Env } from "../config/env.js";
import { requireAuth } from "../middleware/auth.js";
import { userStats } from "../services/stats.js";

// /api/stats/me: points, quiz history and per-deck results for the dashboard (F6).
export function statsRouter(env: Env) {
  const router = Router();
  router.use(requireAuth(env.JWT_SECRET));
  router.get("/me", async (req, res) => {
    res.json(await userStats(req.userId!));
  });
  return router;
}
