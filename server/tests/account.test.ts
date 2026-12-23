import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { disconnectDb } from "../src/db/connect.js";
import { UserModel } from "../src/db/models/User.js";
import { createGoogleClient, type GoogleProfile } from "../src/services/google.js";
import { createMailer, welcomeMail, type Mail } from "../src/services/mailer.js";
import { clearDb, connectTestDb, testApp, testEnv } from "./helpers.js";
import { as, signUp } from "./social-helpers.js";

const sent: Mail[] = [];
let googleUser: GoogleProfile;
const app = testApp({}, undefined, {
  mailer: { enabled: true, send: async (m) => void sent.push(m) },
  google: {
    authUrl: ({ state }) => `https://google.test/?state=${state}`,
    profile: async ({ code }) => {
      if (code !== "good-code") throw new Error("bad code");
      return googleUser;
    },
  },
});
const cookies = (res: request.Response) => (res.headers["set-cookie"] ?? []) as unknown as string[];
const linkToken = () => new URL(sent.at(-1)!.text.match(/http\S+/)![0]).searchParams.get("token")!;

beforeAll(connectTestDb);
beforeEach(async () => {
  await clearDb();
  sent.length = 0;
  googleUser = { googleId: "g-1", email: "ana@example.com", name: "Ana G" };
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterAll(disconnectDb);

describe("welcome e-mail", () => {
  it("is sent after sign-up and its link confirms the address", async () => {
    const ana = await signUp(app, "Ana", false);
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe("ana@example.com");
    expect((await as(app, ana).get("/auth/me")).body.user.emailVerified).toBe(false);
    expect((await request(app).post("/api/auth/verify-email").send({ token: linkToken() })).status).toBe(204);
    expect((await as(app, ana).get("/auth/me")).body.user.emailVerified).toBe(true);
  });

  it("rejects a forged link, and the link's token does not work as a login", async () => {
    await signUp(app, "Ana", false);
    expect((await request(app).post("/api/auth/verify-email").send({ token: "x.y.z" })).body.error.code).toBe("INVALID_LINK");
    expect((await request(app).get("/api/auth/me").set("Cookie", `token=${linkToken()}`)).status).toBe(401);
  });

  it("a login token does not work as a confirm link", async () => {
    const ana = await signUp(app, "Ana", false);
    const token = ana.cookie[0].match(/token=([^;]+)/)![1];
    expect((await request(app).post("/api/auth/verify-email").send({ token })).status).toBe(400);
  });

  it("can be sent again, but not without limit, and not once confirmed", async () => {
    const ana = await signUp(app, "Ana", false);
    for (let i = 0; i < 3; i++) expect((await as(app, ana).post("/auth/verify-email/resend")).status).toBe(204);
    expect(sent).toHaveLength(4);
    expect((await as(app, ana).post("/auth/verify-email/resend")).status).toBe(429);
    const bob = await signUp(app, "Bob");
    await as(app, bob).post("/auth/verify-email/resend");
    expect(sent.filter((m) => m.to === "bob@example.com")).toHaveLength(1);
  });

  it("a broken mail service does not stop sign-up", async () => {
    const broken = testApp({}, undefined, { mailer: { enabled: true, send: () => Promise.reject(new Error("down")) } });
    expect((await signUp(broken, "Ana")).id).toBeTruthy();
  });

  it("escapes the name in HTML", () => {
    expect(welcomeMail({ name: "<b>x</b>", email: "a@b.co" }, null).html).not.toContain("<b>x");
  });

  it("calls Brevo with the key, and reports a refusal", async () => {
    const env = testEnv({ BREVO_API_KEY: "key-1", MAIL_FROM: "me@example.com" });
    const ok = vi.fn(async () => new Response("{}", { status: 201 }));
    const mail = welcomeMail({ name: "Ana", email: "a@b.co" }, null);
    await createMailer(env, ok as unknown as typeof fetch).send(mail);
    const [url, init] = ok.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.brevo.com/v3/smtp/email");
    expect((init.headers as Record<string, string>)["api-key"]).toBe("key-1");
    expect(JSON.parse(String(init.body))).toMatchObject({ sender: { email: "me@example.com" }, to: [{ email: "a@b.co" }] });
    const bad = vi.fn(async () => new Response("no", { status: 401 }));
    await expect(createMailer(env, bad as unknown as typeof fetch).send(mail)).rejects.toThrow("401");
    expect(createMailer(testEnv({ NODE_ENV: "production" })).enabled).toBe(false);
  });
});

describe("change password", () => {
  const change = (user: { id: string; cookie: string[] }, currentPassword: string, newPassword = "new-password-2") =>
    as(app, user).put("/auth/password", { currentPassword, newPassword });

  it("needs the current password, logs out other devices and keeps this one", async () => {
    const ana = await signUp(app, "Ana");
    expect((await change(ana, "wrong")).body.error.code).toBe("WRONG_PASSWORD");
    expect((await change(ana, "test-password-1", "short")).status).toBe(400);
    const res = await change(ana, "test-password-1");
    expect(res.status).toBe(200);
    expect((await as(app, ana).get("/auth/me")).status).toBe(401); // the old cookie
    expect((await as(app, { ...ana, cookie: cookies(res) }).get("/auth/me")).status).toBe(200);
    const login = (password: string) => request(app).post("/api/auth/login").send({ email: "ana@example.com", password });
    expect((await login("test-password-1")).status).toBe(401);
    expect((await login("new-password-2")).status).toBe(200);
  });
});

describe("edit profile", () => {
  it("changes the public details and cleans the username", async () => {
    const ana = await signUp(app, "Ana");
    const res = await as(app, ana).patch("/users/me", { name: "Ana P", username: " Ana_P ", bio: "IT student", avatarColor: "teal" });
    expect(res.body.user).toMatchObject({ name: "Ana P", username: "ana_p", bio: "IT student", avatarColor: "teal", hasPassword: true });
  });
  it("refuses taken or invalid usernames and ignores fields that are not editable", async () => {
    const ana = await signUp(app, "Ana");
    await signUp(app, "Bob");
    expect((await as(app, ana).patch("/users/me", { username: "BOB" })).status).toBe(409);
    expect((await as(app, ana).patch("/users/me", { username: "a b" })).status).toBe(400);
    expect((await as(app, ana).patch("/users/me", { points: 9999, emailVerified: true })).status).toBe(400);
    await as(app, ana).patch("/users/me", { bio: "x", points: 9999 });
    expect((await UserModel.findById(ana.id))!.points).toBe(0);
  });
});

describe("sign in with Google", () => {
  async function signIn(options: { code?: string; state?: string; next?: string } = {}) {
    const start = await request(app).get("/api/auth/google").query(options.next ? { next: options.next } : {});
    const state = new URL(start.headers.location).searchParams.get("state");
    return request(app)
      .get("/api/auth/google/callback")
      .query({ code: options.code ?? "good-code", state: options.state ?? state })
      .set("Cookie", cookies(start).map((c) => c.split(";")[0]));
  }
  const login = (res: request.Response) => cookies(res).find((c) => c.startsWith("token="));

  it("creates a confirmed account without a password, then finds it again", async () => {
    const res = await signIn({ next: "/groups" });
    expect(res.headers.location).toBe("http://localhost:3000/groups");
    const me = await request(app).get("/api/auth/me").set("Cookie", login(res)!);
    expect(me.body.user).toMatchObject({ email: "ana@example.com", emailVerified: true, hasPassword: false, hasGoogle: true });
    expect(sent.at(-1)!.text).not.toContain("http");
    await signIn();
    expect(await UserModel.countDocuments()).toBe(1);
    // No password: password login fails, but a first password can be set.
    expect((await request(app).post("/api/auth/login").send({ email: "ana@example.com", password: "x" })).status).toBe(401);
    const set = await request(app).put("/api/auth/password").set("Cookie", login(res)!).send({ newPassword: "first-password" });
    expect(set.body.user.hasPassword).toBe(true);
  });

  it("links to a confirmed account and keeps its password", async () => {
    const ana = await signUp(app, "Ana");
    await signIn();
    expect((await as(app, ana).get("/auth/me")).body.user).toMatchObject({ hasGoogle: true, hasPassword: true });
  });

  it("removes the password of an unconfirmed account, which someone else may have made", async () => {
    const intruder = await signUp(app, "Ana", false);
    await signIn();
    expect((await as(app, intruder).get("/auth/me")).status).toBe(401);
    expect((await request(app).post("/api/auth/login").send({ email: "ana@example.com", password: "test-password-1" })).status).toBe(401);
  });

  it("refuses a wrong state, a bad code, and return addresses on other sites", async () => {
    for (const res of [await signIn({ state: "forged" }), await signIn({ code: "bad" })]) {
      expect(res.headers.location).toBe("http://localhost:3000/login?error=google");
      expect(login(res)).toBeUndefined();
    }
    for (const next of ["https://evil.test", "//evil.test", "/\\evil.test"]) {
      expect((await signIn({ next })).headers.location).toBe("http://localhost:3000/dashboard");
    }
  });

  it("is hidden without keys", async () => {
    const plain = testApp();
    expect((await request(plain).get("/api/auth/providers")).body).toEqual({ google: false });
    expect((await request(plain).get("/api/auth/google")).status).toBe(404);
  });

  it("checks who the ID token is for, its age, our nonce and the confirmed e-mail", async () => {
    const env = testEnv({ GOOGLE_CLIENT_ID: "client-1", GOOGLE_CLIENT_SECRET: "secret-1" });
    const good = { iss: "https://accounts.google.com", aud: "client-1", sub: "42", exp: Date.now() / 1000 + 60, nonce: "n", email: "A@b.co", email_verified: true, name: "Ana" };
    const profile = (claims: object) => {
      const id_token = `h.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.s`;
      const reply = (async () => Response.json({ id_token })) as unknown as typeof fetch;
      return createGoogleClient(env, reply)!.profile({ code: "c", nonce: "n", verifier: "v" });
    };
    await expect(profile(good)).resolves.toEqual({ googleId: "42", email: "a@b.co", name: "Ana" });
    for (const bad of [{ aud: "other" }, { nonce: "x" }, { exp: 1 }, { iss: "https://evil.test" }, { email_verified: false }]) {
      await expect(profile({ ...good, ...bad })).rejects.toThrow();
    }
  });
});
