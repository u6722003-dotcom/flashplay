import { Schema, model, type InferSchemaType, type HydratedDocument } from "mongoose";

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 50 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    // Only the bcrypt hash is stored, never the password itself.
    // select: false means queries leave it out unless asked for explicitly.
    passwordHash: { type: String, required: true, select: false },
    points: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true },
);

export type User = InferSchemaType<typeof userSchema>;
export type UserDoc = HydratedDocument<User>;
export const UserModel = model("User", userSchema);

// The only shape of a user that ever leaves the API.
export function toPublicUser(user: UserDoc) {
  return { id: user.id as string, name: user.name, email: user.email, points: user.points };
}
