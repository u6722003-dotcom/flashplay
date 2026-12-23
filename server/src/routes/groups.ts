import { Router } from "express";
import { z } from "zod";
import type { Env } from "../config/env.js";
import { requireAuth } from "../middleware/auth.js";
import { limitPerUser } from "../middleware/limits.js";
import { validateBody } from "../middleware/validate.js";
import * as groups from "../services/groups.js";

const ids = z.array(z.string().min(1)).max(49);
const name = z.string().trim().min(1, "is required").max(60, "must be at most 60 characters");
const course = z.string().trim().max(60, "must be at most 60 characters");
const createSchema = z.object({ name, course: course.optional(), memberIds: ids.optional() });
const updateSchema = z.object({ name, course }).partial().refine((v) => Object.keys(v).length > 0, "Nothing to update");
const membersSchema = z.object({ memberIds: ids.min(1) });
const deckSchema = z.object({ deckId: z.string().min(1, "is required") });
const messageSchema = z.object({ text: z.string().trim().min(1, "cannot be empty").max(1000, "must be at most 1000 characters") });

export function groupsRouter(env: Env) {
  const router = Router();
  router.use(requireAuth(env.JWT_SECRET));
  const id = (req: { params: Record<string, string | string[]> }, key = "id") => String(req.params[key]);

  router.get("/", async (req, res) => {
    res.json({ groups: await groups.listGroups(req.userId!) });
  });
  router.post("/", limitPerUser(20, 60), validateBody(createSchema), async (req, res) => {
    res.status(201).json(await groups.createGroup(req.userId!, req.body));
  });
  router.get("/:id", async (req, res) => {
    res.json({ group: await groups.groupDetail(req.userId!, id(req)) });
  });
  router.patch("/:id", validateBody(updateSchema), async (req, res) => {
    await groups.updateGroup(req.userId!, id(req), req.body);
    res.status(204).end();
  });
  router.delete("/:id", async (req, res) => {
    await groups.deleteGroup(req.userId!, id(req));
    res.status(204).end();
  });

  router.post("/:id/members", validateBody(membersSchema), async (req, res) => {
    await groups.addMembers(req.userId!, id(req), req.body.memberIds);
    res.status(204).end();
  });
  // Your own id: leave the group. Someone else's: owner only.
  router.delete("/:id/members/:userId", async (req, res) => {
    await groups.removeMember(req.userId!, id(req), id(req, "userId"));
    res.status(204).end();
  });

  router.post("/:id/decks", validateBody(deckSchema), async (req, res) => {
    await groups.shareDeck(req.userId!, id(req), req.body.deckId);
    res.status(204).end();
  });
  router.delete("/:id/decks/:deckId", async (req, res) => {
    await groups.unshareDeck(req.userId!, id(req), id(req, "deckId"));
    res.status(204).end();
  });

  router.get("/:id/messages", async (req, res) => {
    const before = typeof req.query.before === "string" ? req.query.before : undefined;
    res.json(await groups.listMessages(req.userId!, id(req), before));
  });
  router.post("/:id/messages", limitPerUser(20, 1, "You are sending messages too fast."), validateBody(messageSchema), async (req, res) => {
    res.status(201).json(await groups.postMessage(req.userId!, id(req), req.body.text));
  });
  router.delete("/:id/messages/:messageId", async (req, res) => {
    await groups.deleteMessage(req.userId!, id(req), id(req, "messageId"));
    res.status(204).end();
  });
  return router;
}
