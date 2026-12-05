import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { UserModel, type UserDoc } from "../db/models/User.js";
import { HttpError } from "../lib/httpError.js";

const BCRYPT_ROUNDS = 12; // cost factor: each extra round doubles the hashing time
const TOKEN_LIFETIME = "7d";

// Compared against when the e-mail does not exist, so a wrong e-mail takes as long
// as a wrong password and response times do not reveal which e-mails are registered.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", BCRYPT_ROUNDS);

export async function registerUser(input: { name: string; email: string; password: string }): Promise<UserDoc> {
  const email = input.email.toLowerCase();
  if (await UserModel.exists({ email })) {
    throw new HttpError(409, "CONFLICT", "An account with this e-mail already exists");
  }
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  try {
    return await UserModel.create({ name: input.name, email, passwordHash });
  } catch (err) {
    // Two registrations with the same e-mail at the same moment: the unique index wins.
    if ((err as { code?: number }).code === 11000) {
      throw new HttpError(409, "CONFLICT", "An account with this e-mail already exists");
    }
    throw err;
  }
}

export async function verifyLogin(email: string, password: string): Promise<UserDoc> {
  const user = await UserModel.findOne({ email: email.toLowerCase() }).select("+passwordHash");
  const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) {
    // Same message for both cases: do not tell an attacker which part was wrong.
    throw new HttpError(401, "UNAUTHORIZED", "Wrong e-mail or password");
  }
  return user;
}

export function signToken(userId: string, secret: string): string {
  return jwt.sign({ sub: userId }, secret, { expiresIn: TOKEN_LIFETIME });
}

// Returns the user id from a valid token, or null if it is missing, forged or expired.
export function readToken(token: string | undefined, secret: string): string | null {
  if (!token) return null;
  try {
    const payload = jwt.verify(token, secret);
    return typeof payload === "object" && typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}
