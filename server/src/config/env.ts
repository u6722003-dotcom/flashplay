import { z } from "zod";

const booleanString = z
  .enum(["true", "false"])
  .transform((v) => v === "true");

// Every environment variable the server uses is declared and checked here,
// so a missing or wrong value stops the server at startup with a clear message.
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  // Proxies between the user and Express: 1 locally (Next.js), 2 on Vercel + Render.
  // Needed so rate limits see the real client address (see docs/run-locally.md).
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(1),
  // Public address of the website, for links in e-mails and the Google sign-in return address.
  APP_URL: z.url().default("http://localhost:3000").transform((v) => v.replace(/\/+$/, "")),
  // E-mail through Brevo. Without a key: printed to the console in development, off in production.
  BREVO_API_KEY: z.string().optional(),
  MAIL_FROM: z.email().optional(), // the sender address confirmed in Brevo
  // Sign in with Google. Without both, the button is hidden.
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  MONGODB_URI: z.string().min(1, "MONGODB_URI is required (see .env.example)"),
  // Database name inside the cluster; tests use a separate one.
  MONGODB_DB_NAME: z.string().min(1).default("flashplay"),
  // Signs the login tokens. Long and random; anyone who knows it can forge logins.
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
  // Failed or successful login attempts allowed per IP address per 15 minutes.
  LOGIN_RATE_LIMIT: z.coerce.number().int().positive().default(10),
  REGISTER_RATE_LIMIT: z.coerce.number().int().positive().default(20), // new accounts per IP per hour
  // Largest accepted upload, in megabytes.
  MAX_UPLOAD_MB: z.coerce.number().positive().max(50).default(10),
  // Longest text kept per document (and sent to the AI); longer text is cut.
  AI_MAX_INPUT_CHARS: z.coerce.number().int().positive().default(60000),
  // AI: the mock is used when AI_MOCK=true or when no Gemini key is set.
  AI_MOCK: booleanString.default(false),
  AI_MOCK_DELAY_MS: z.coerce.number().int().min(0).default(800),
  GEMINI_API_KEY: z.string().optional(),
  // A stable model with a free tier; see docs/ai-pipeline.md before changing it.
  GEMINI_MODEL: z.string().min(1).default("gemini-3.5-flash-lite"),
  // Deck generations allowed per user per hour (protects the AI quota).
  GENERATION_LIMIT_PER_HOUR: z.coerce.number().int().positive().default(10),
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  // An empty value in .env ("GEMINI_API_KEY=") counts as not set.
  const cleaned = Object.fromEntries(Object.entries(source).filter(([, v]) => v !== ""));
  const result = envSchema.safeParse(cleaned);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new Error(`Invalid environment variables:\n${problems}`);
  }
  return result.data;
}
