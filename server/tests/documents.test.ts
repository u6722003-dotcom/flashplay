import path from "node:path";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { disconnectDb } from "../src/db/connect.js";
import { DocumentModel } from "../src/db/models/Document.js";
import { clearDb, connectTestDb, testApp } from "./helpers.js";

const app = testApp({ MAX_UPLOAD_MB: 0.02, AI_MAX_INPUT_CHARS: 500 }); // ~20 KB limit for the 413 test
const fixture = (name: string) => path.join(import.meta.dirname, "fixtures", name);

async function login(email: string) {
  const res = await request(app)
    .post("/api/auth/register")
    .send({ name: "Tester", email, password: "test-password-1" });
  return res.headers["set-cookie"] as unknown as string[];
}

beforeAll(connectTestDb);
beforeEach(clearDb);
afterAll(disconnectDb);

describe("POST /api/documents", () => {
  it("requires login", async () => {
    // No file attached: the server answers 401 before reading the body, so a large
    // upload here would be cut off mid-send (ECONNRESET), which is the intended behaviour.
    const res = await request(app).post("/api/documents");
    expect(res.status).toBe(401);
  });

  it("extracts and saves the text, but not the file", async () => {
    const cookie = await login("a@example.com");
    const res = await request(app).post("/api/documents").set("Cookie", cookie).attach("file", fixture("sample.pdf"));

    expect(res.status).toBe(201);
    expect(res.body.document).toMatchObject({ originalName: "sample.pdf", fileType: "pdf", units: 2 });
    expect(res.body.document.preview).toContain("Photosynthesis");
    const saved = await DocumentModel.findById(res.body.document.id).lean();
    expect(saved!.text.length).toBe(res.body.document.chars);
    expect(Object.keys(saved!)).not.toContain("buffer");
  });

  it("cuts long text to AI_MAX_INPUT_CHARS and says so", async () => {
    const cookie = await login("a@example.com");
    const res = await request(app).post("/api/documents").set("Cookie", cookie).attach("file", fixture("sample.txt"));
    expect(res.status).toBe(201);
    expect(res.body.document).toMatchObject({ chars: 500, truncated: true });
  });

  it("rejects a file over the size limit with 413", async () => {
    const cookie = await login("a@example.com");
    const res = await request(app).post("/api/documents").set("Cookie", cookie).attach("file", fixture("sample.docx"));
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe("FILE_TOO_LARGE");
  });

  it("rejects an unsupported file with 415", async () => {
    const cookie = await login("a@example.com");
    const res = await request(app).post("/api/documents").set("Cookie", cookie).attach("file", fixture("fake.pdf"));
    expect(res.status).toBe(415);
  });

  it("rejects a request without a file with 400", async () => {
    const cookie = await login("a@example.com");
    const res = await request(app).post("/api/documents").set("Cookie", cookie).field("note", "no file");
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});

describe("GET /api/documents/:id", () => {
  it("returns 404 for another user's document", async () => {
    const alice = await login("alice@example.com");
    const upload = await request(app).post("/api/documents").set("Cookie", alice).attach("file", fixture("sample.md"));
    const bob = await login("bob@example.com");

    const asBob = await request(app).get(`/api/documents/${upload.body.document.id}`).set("Cookie", bob);
    const asAlice = await request(app).get(`/api/documents/${upload.body.document.id}`).set("Cookie", alice);
    expect(asBob.status).toBe(404);
    expect(asAlice.status).toBe(200);
  });

  it("returns 404 for an invalid id", async () => {
    const cookie = await login("a@example.com");
    const res = await request(app).get("/api/documents/not-an-id").set("Cookie", cookie);
    expect(res.status).toBe(404);
  });
});
