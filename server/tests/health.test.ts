import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { connectDb, disconnectDb } from "../src/db/connect.js";

// Tests read server/.env for the cluster address, but always use a separate
// database ("flashplay-test") so they never touch development data.
try {
  process.loadEnvFile(".env");
} catch {
  // no .env file: MONGODB_URI must come from the environment
}
const TEST_DB_URI = process.env.MONGODB_URI ?? "";
const app = createApp();

describe("GET /api/health", () => {
  afterAll(disconnectDb);

  it("returns 503 when the database is not connected", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ ok: false, db: "down" });
  });

  it("returns 200 when the database is connected", async () => {
    await connectDb(TEST_DB_URI, "flashplay-test");
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, db: "up" });
  });
});

describe("unknown routes", () => {
  it("return 404 in the standard error format", async () => {
    const res = await request(app).get("/api/nope");
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });
});
