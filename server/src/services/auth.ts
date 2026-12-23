import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { UserModel, type UserDoc } from "../db/models/User.js";
import { HttpError } from "../lib/httpError.js";
import type { GoogleProfile } from "./google.js";

const BCRYPT_ROUNDS = 12; // cost factor: each extra round doubles the hashing time
const TOKEN_LIFETIME = "7d";

// Compared against when the e-mail does not exist, so a wrong e-mail takes as long
// as a wrong password and response times do not reveal which e-mails are registered.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", BCRYPT_ROUNDS);

const isDuplicate = (err: unknown, field: string) => {
  const e = err as { code?: number; keyPattern?: Record<string, unknown> };
  return e.code === 11000 && field in (e.keyPattern ?? {});
};
const emailTaken = () => new HttpError(409, "CONFLICT", "An account with this e-mail already exists");

// "Ana Pop" -> "ana_pop_4821". The number keeps it unique and does not reveal the e-mail.
function suggestUsername(name: string): string {
  const base = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 15);
  return `${base || "student"}_${Math.floor(1000 + Math.random() * 9000)}`;
}

async function createUser(fields: { name: string; email: string; passwordHash?: string; googleId?: string; emailVerified?: boolean }) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await UserModel.create({ ...fields, username: suggestUsername(fields.name) });
    } catch (err) {
      // Two registrations with the same e-mail at the same moment: the unique index wins.
      if (isDuplicate(err, "email")) throw emailTaken();
      if (!isDuplicate(err, "username") || attempt === 5) throw err;
    }
  }
}

export async function registerUser(input: { name: string; email: string; password: string }): Promise<UserDoc> {
  const email = input.email.toLowerCase();
  if (await UserModel.exists({ email })) throw emailTaken();
  return createUser({ name: input.name, email, passwordHash: await bcrypt.hash(input.password, BCRYPT_ROUNDS) });
}

// Accounts made before usernames existed get one when the server starts.
export async function addMissingUsernames() {
  for (const user of await UserModel.find({ username: { $exists: false } }, { name: 1 })) {
    for (let attempt = 1; attempt <= 5; attempt++) {
      try {
        await UserModel.updateOne({ _id: user._id }, { $set: { username: suggestUsername(user.name) } });
        break;
      } catch (err) {
        if (!isDuplicate(err, "username")) throw err;
      }
    }
  }
}

export async function verifyLogin(email: string, password: string): Promise<UserDoc> {
  const user = await UserModel.findOne({ email: email.toLowerCase() }).select("+passwordHash");
  const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user?.passwordHash || !ok) {
    // Same message for every case: do not tell an attacker which part was wrong.
    throw new HttpError(401, "UNAUTHORIZED", "Wrong e-mail or password");
  }
  return user;
}

// Finds or creates the account of a Google user. Google has confirmed the e-mail address.
export async function loginWithGoogle(profile: GoogleProfile): Promise<{ user: UserDoc; created: boolean }> {
  const known = await UserModel.findOne({ googleId: profile.googleId });
  if (known) return { user: known, created: false };

  const sameEmail = await UserModel.findOne({ email: profile.email });
  if (!sameEmail) {
    return { user: await createUser({ name: profile.name, email: profile.email, googleId: profile.googleId, emailVerified: true }), created: true };
  }
  // Link Google to the existing account. If its e-mail was never confirmed, someone else may
  // have registered it to wait for the real owner: drop that password and all its logins.
  const user = await UserModel.findByIdAndUpdate(
    sameEmail._id,
    sameEmail.emailVerified
      ? { $set: { googleId: profile.googleId } }
      : { $set: { googleId: profile.googleId, emailVerified: true }, $unset: { passwordHash: 1 }, $inc: { tokenVersion: 1 } },
    { returnDocument: "after" },
  );
  return { user: user!, created: false };
}

// Changes the password, or sets a first one for a Google account. Raising tokenVersion logs
// out every other device; the caller gives this browser a new token.
export async function changePassword(userId: string, current: string | undefined, next: string): Promise<UserDoc> {
  const user = await UserModel.findById(userId).select("+passwordHash");
  if (!user) throw new HttpError(401, "UNAUTHORIZED", "Please log in");
  if (user.passwordHash) {
    if (!(await bcrypt.compare(current ?? "", user.passwordHash))) {
      throw new HttpError(400, "WRONG_PASSWORD", "Your current password is not correct");
    }
    if (current === next) throw new HttpError(400, "VALIDATION_ERROR", "The new password must be different from the current one");
  }
  const updated = await UserModel.findByIdAndUpdate(
    userId,
    { $set: { passwordHash: await bcrypt.hash(next, BCRYPT_ROUNDS) }, $inc: { tokenVersion: 1 } },
    { returnDocument: "after" },
  ).select("+passwordHash");
  return updated!;
}

export async function updateProfile(userId: string, changes: { name?: string; username?: string; bio?: string; avatarColor?: string }): Promise<UserDoc> {
  try {
    const user = await UserModel.findByIdAndUpdate(userId, { $set: changes }, { returnDocument: "after", runValidators: true }).select("+passwordHash");
    return user!;
  } catch (err) {
    if (isDuplicate(err, "username")) throw new HttpError(409, "CONFLICT", "This username is already taken");
    throw err;
  }
}

export function signToken(user: UserDoc, secret: string): string {
  return jwt.sign({ sub: user.id, v: user.tokenVersion }, secret, { expiresIn: TOKEN_LIFETIME });
}

function readJwt(token: string | undefined, secret: string): jwt.JwtPayload | null {
  if (!token) return null;
  try {
    const payload = jwt.verify(token, secret, { algorithms: ["HS256"] });
    return typeof payload === "object" && typeof payload.sub === "string" ? payload : null;
  } catch {
    return null;
  }
}

// Returns the user id from a valid login token, or null if it is missing, forged, expired,
// made for another purpose, or older than the last password change.
export async function readToken(token: string | undefined, secret: string): Promise<string | null> {
  const payload = readJwt(token, secret);
  if (!payload || payload.purpose !== undefined) return null;
  const user = await UserModel.findById(payload.sub, { tokenVersion: 1 });
  return user && user.tokenVersion === (payload.v ?? 0) ? user.id : null;
}

// Short-lived signed tokens for one purpose. `purpose` keeps them from working as a login.
export function signPurpose(purpose: string, sub: string, data: object, secret: string, expiresIn: "24h" | "10m") {
  return jwt.sign({ ...data, sub, purpose }, secret, { expiresIn });
}
export function readPurpose(purpose: string, token: string | undefined, secret: string) {
  const payload = readJwt(token, secret);
  return payload?.purpose === purpose ? payload : null;
}

export async function confirmEmail(token: string, secret: string): Promise<void> {
  const payload = readPurpose("verify-email", token, secret);
  // The address is part of the token, so an old link cannot confirm a different address.
  const user = payload && (await UserModel.findOneAndUpdate({ _id: payload.sub, email: payload.email }, { $set: { emailVerified: true } }));
  if (!user) throw new HttpError(400, "INVALID_LINK", "This link is not valid any more. Ask for a new one in your profile.");
}
