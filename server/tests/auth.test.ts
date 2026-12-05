import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { disconnectDb } from "../src/db/connect.js";
import { UserModel } from "../src/db/models/User.js";
import { clearDb, connectTestDb, testApp } from "./helpers.js";

const app = testApp();
const alice = { name: "Alice", email: "Alice@Example.com", password: "test-password-1" };

// Registers alice and returns the Set-Cookie header (the login cookie).
async function registerAlice() {
  const res = await request(app).post("/api/auth/register").send(alice);
  expect(res.status).toBe(201);
  return res.headers["set-cookie"] as unknown as string[];
}

beforeAll(connectTestDb);
beforeEach(clearDb);
afterAll(disconnectDb);

describe("POST /api/auth/register", () => {
  it("creates the user, sets an httpOnly cookie and never returns the password", async () => {
    const res = await request(app).post("/api/auth/register").send(alice);

    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ name: "Alice", email: "alice@example.com", points: 0 });
    expect(res.body.user.passwordHash).toBeUndefined();
    const cookie = (res.headers["set-cookie"] as unknown as string[])[0];
    expect(cookie).toMatch(/^token=/);
    expect(cookie).toMatch(/HttpOnly/i);
  });

  it("stores a bcrypt hash, not the password", async () => {
    await registerAlice();
    const stored = await UserModel.findOne({ email: "alice@example.com" }).select("+passwordHash");
    expect(stored!.passwordHash).not.toBe(alice.password);
    expect(stored!.passwordHash).toMatch(/^\$2[aby]\$12\$/);
  });

  it("rejects a duplicate e-mail with 409, whatever the letter case", async () => {
    await registerAlice();
    const res = await request(app)
      .post("/api/auth/register")
      .send({ ...alice, email: "ALICE@example.com" });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("CONFLICT");
  });

  it.each([
    ["a short password", { ...alice, password: "short" }, "password"],
    ["an invalid e-mail", { ...alice, email: "not-an-email" }, "email"],
    ["an empty name", { ...alice, name: "   " }, "name"],
  ])("rejects %s with 400", async (_label, body, field) => {
    const res = await request(app).post("/api/auth/register").send(body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(res.body.error.message).toContain(field);
  });
});

describe("POST /api/auth/login", () => {
  it("logs in with the right password and sets the cookie", async () => {
    await registerAlice();
    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: "alice@example.com", password: alice.password });
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe("alice@example.com");
    expect((res.headers["set-cookie"] as unknown as string[])[0]).toMatch(/^token=/);
  });

  it("gives the same 401 for a wrong password and an unknown e-mail", async () => {
    await registerAlice();
    const wrongPassword = await request(app)
      .post("/api/auth/login")
      .send({ email: alice.email, password: "wrong-test-password" });
    const unknownEmail = await request(app)
      .post("/api/auth/login")
      .send({ email: "nobody@example.com", password: alice.password });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body).toEqual(unknownEmail.body);
  });

  it("returns 429 after too many attempts", async () => {
    const limitedApp = testApp({ LOGIN_RATE_LIMIT: 2 });
    const attempt = () =>
      request(limitedApp).post("/api/auth/login").send({ email: "x@example.com", password: "whatever" });
    await attempt();
    await attempt();
    const third = await attempt();
    expect(third.status).toBe(429);
    expect(third.body.error.code).toBe("RATE_LIMITED");
  });

  it("limits how many accounts one address can create", async () => {
    const limitedApp = testApp({ REGISTER_RATE_LIMIT: 2 });
    const register = (n: number) =>
      request(limitedApp).post("/api/auth/register").send({ name: "Tester", email: `limit${n}@example.com`, password: "test-password-1" });
    expect((await register(1)).status).toBe(201);
    expect((await register(2)).status).toBe(201);
    const third = await register(3);
    expect(third.status).toBe(429);
    expect(third.body.error.code).toBe("RATE_LIMITED");
  });
});

describe("GET /api/auth/me and logout", () => {
  it("returns 401 without a cookie", async () => {
    const res = await request(app).get("/api/auth/me");
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHORIZED");
  });

  it("returns 401 with a forged token", async () => {
    const res = await request(app).get("/api/auth/me").set("Cookie", "token=not.a.realtoken");
    expect(res.status).toBe(401);
  });

  it("returns the current user with a valid cookie", async () => {
    const cookies = await registerAlice();
    const res = await request(app).get("/api/auth/me").set("Cookie", cookies);
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ name: "Alice", email: "alice@example.com" });
  });

  it("logout clears the cookie", async () => {
    const res = await request(app).post("/api/auth/logout");
    expect(res.status).toBe(204);
    expect((res.headers["set-cookie"] as unknown as string[])[0]).toMatch(/^token=;.*Expires=Thu, 01 Jan 1970/);
  });
});
