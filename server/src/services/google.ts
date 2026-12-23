import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import type { Env } from "../config/env.js";

// "Sign in with Google": the OpenID Connect authorization code flow with PKCE.
//   1. We send the browser to Google with a random `state` and `nonce`.
//   2. Google sends it back to our callback with a one-time code.
//   3. The server swaps the code (plus our secret) for an ID token that says who the user is.
// We never see the user's Google password, and we ask for nothing but name and e-mail.

export type GoogleProfile = { googleId: string; email: string; name: string };
export type GoogleClient = {
  authUrl(p: { state: string; nonce: string; verifier: string }): string;
  profile(p: { code: string; nonce: string; verifier: string }): Promise<GoogleProfile>;
};

const claimsSchema = z.object({
  iss: z.enum(["https://accounts.google.com", "accounts.google.com"]),
  aud: z.string(),
  sub: z.string().min(1),
  exp: z.number(),
  nonce: z.string(),
  email: z.email(),
  email_verified: z.literal(true),
  name: z.string().optional(),
});

export const randomToken = () => randomBytes(32).toString("base64url");

// Null when no Google keys are configured: the button is then hidden.
export function createGoogleClient(env: Env, fetchFn: typeof fetch = fetch): GoogleClient | null {
  const { GOOGLE_CLIENT_ID: clientId, GOOGLE_CLIENT_SECRET: clientSecret } = env;
  if (!clientId || !clientSecret) return null;
  const redirectUri = `${env.APP_URL}/api/auth/google/callback`;

  return {
    authUrl({ state, nonce, verifier }) {
      return `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: "code",
        scope: "openid email profile",
        state,
        nonce,
        code_challenge: createHash("sha256").update(verifier).digest("base64url"),
        code_challenge_method: "S256",
        prompt: "select_account",
      })}`;
    },
    async profile({ code, nonce, verifier }) {
      const res = await fetchFn("https://oauth2.googleapis.com/token", {
        method: "POST",
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
          grant_type: "authorization_code",
          code_verifier: verifier,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`Google token endpoint answered ${res.status}`);
      const { id_token } = z.object({ id_token: z.string() }).parse(await res.json());
      // The token comes straight from Google over HTTPS, so its signature needs no extra check;
      // who it is for (aud), who made it (iss), its age and our nonce are still verified.
      const claims = claimsSchema.parse(JSON.parse(Buffer.from(id_token.split(".")[1] ?? "", "base64url").toString("utf8")));
      if (claims.aud !== clientId || claims.nonce !== nonce || claims.exp * 1000 < Date.now()) throw new Error("Invalid Google ID token");
      return { googleId: claims.sub, email: claims.email.toLowerCase(), name: (claims.name || claims.email.split("@")[0]).slice(0, 50) };
    },
  };
}
