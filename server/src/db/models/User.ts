import { Schema, model, type InferSchemaType, type HydratedDocument } from "mongoose";

export const AVATAR_COLORS = ["cobalt", "banana", "green", "red", "purple", "teal"] as const;
export const USERNAME_RULE = /^[a-z0-9_]{3,20}$/;

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 50 },
    // Public handle friends search for. Made from the name at sign-up, editable in the profile.
    username: { type: String, lowercase: true, trim: true, match: USERNAME_RULE },
    bio: { type: String, trim: true, maxlength: 160, default: "" },
    avatarColor: { type: String, enum: AVATAR_COLORS, default: "cobalt" },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    emailVerified: { type: Boolean, default: false },
    // Only the bcrypt hash is stored, never the password itself. Missing for accounts that
    // only use Google. select: false means queries leave it out unless asked for explicitly.
    passwordHash: { type: String, select: false },
    googleId: { type: String }, // Google's permanent id of the account ("sub")
    // Part of every login token. Raising it makes all older tokens invalid (password change).
    tokenVersion: { type: Number, default: 0 },
    points: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true },
);
// Unique only when present, so accounts without a value do not clash with each other.
userSchema.index({ username: 1 }, { unique: true, partialFilterExpression: { username: { $type: "string" } } });
userSchema.index({ googleId: 1 }, { unique: true, partialFilterExpression: { googleId: { $type: "string" } } });

export type User = InferSchemaType<typeof userSchema>;
export type UserDoc = HydratedDocument<User>;
export const UserModel = model("User", userSchema);

// What a user sees about their own account. Load it with .select("+passwordHash"), because
// hasPassword depends on it; the hash itself never leaves the API.
export function toOwnUser(user: UserDoc) {
  return {
    id: user.id as string,
    name: user.name,
    username: user.username ?? "",
    bio: user.bio,
    avatarColor: user.avatarColor,
    email: user.email,
    emailVerified: user.emailVerified,
    hasPassword: Boolean(user.passwordHash),
    hasGoogle: Boolean(user.googleId),
    points: user.points,
  };
}

// What other users may see: never the e-mail address.
export function toUserCard(user: UserDoc) {
  return { id: user.id as string, name: user.name, username: user.username ?? "", avatarColor: user.avatarColor };
}
export type UserCard = ReturnType<typeof toUserCard>;
