import { Schema, model, Types } from "mongoose";

// One document per pair of users: a request while pending, a friendship once accepted.
const friendshipSchema = new Schema(
  {
    // Both ids in sorted order, so A->B and B->A are the same pair and cannot exist twice.
    pair: { type: String, required: true, unique: true },
    requesterId: { type: Types.ObjectId, ref: "User", required: true },
    recipientId: { type: Types.ObjectId, ref: "User", required: true },
    status: { type: String, enum: ["pending", "accepted"], default: "pending" },
  },
  { timestamps: true },
);
friendshipSchema.index({ requesterId: 1, status: 1 });
friendshipSchema.index({ recipientId: 1, status: 1 });

export const pairOf = (a: string, b: string) => [a, b].sort().join(":");
export const FriendshipModel = model("Friendship", friendshipSchema);
