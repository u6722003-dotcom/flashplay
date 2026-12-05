import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { disconnectDb } from "../src/db/connect.js";
import { connectTestDb, testApp } from "./helpers.js";

const app = testApp();

describe("GET /api/health", () => {
  afterAll(disconnectDb);

  it("returns 503 when the database is not connected", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ ok: false, db: "down" });
  });

  it("returns 200 when the database is connected", async () => {
    await connectTestDb();
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, db: "up" });
    expect(typeof res.body.ip).toBe("string");
  });

  it("tells proxies and browsers not to store API responses", async () => {
    const res = await request(app).get("/api/health");
    expect(res.headers["cache-control"]).toBe("no-store");
  });
});

describe("unknown routes", () => {
  it("return 404 in the standard error format", async () => {
    const res = await request(app).get("/api/nope");
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });
});
