import { z } from "zod";

// Every environment variable the server uses is declared and checked here,
// so a missing or wrong value stops the server at startup with a clear message.
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  MONGODB_URI: z.string().min(1, "MONGODB_URI is required (see .env.example)"),
  // Database name inside the cluster; tests use a separate one.
  MONGODB_DB_NAME: z.string().min(1).default("flashplay"),
  // Signs the login tokens. Long and random; anyone who knows it can forge logins.
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
  // Failed or successful login attempts allowed per IP address per 15 minutes.
  LOGIN_RATE_LIMIT: z.coerce.number().int().positive().default(10),
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new Error(`Invalid environment variables:\n${problems}`);
  }
  return result.data;
}
