import { Schema, model, Types, type InferSchemaType, type HydratedDocument } from "mongoose";

export const MAX_MEMBERS = 50;
export const MAX_SHARED_DECKS = 100;

// A class group. Members and shared decks are embedded: both lists are small and are
// always needed together with the group.
const groupSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    course: { type: String, trim: true, maxlength: 60, default: "" }, // the class the group is for
    ownerId: { type: Types.ObjectId, ref: "User", required: true },
    members: [new Schema({ userId: { type: Types.ObjectId, ref: "User", required: true }, joinedAt: { type: Date, default: Date.now } }, { _id: false })],
    decks: [
      new Schema(
        {
          deckId: { type: Types.ObjectId, ref: "Deck", required: true },
          sharedBy: { type: Types.ObjectId, ref: "User", required: true },
          sharedAt: { type: Date, default: Date.now },
        },
        { _id: false },
      ),
    ],
  },
  { timestamps: true },
);
groupSchema.index({ "members.userId": 1 });
groupSchema.index({ "decks.deckId": 1 });

export type GroupDoc = HydratedDocument<InferSchemaType<typeof groupSchema>>;
export const GroupModel = model("Group", groupSchema);

const messageSchema = new Schema(
  {
    groupId: { type: Types.ObjectId, ref: "Group", required: true },
    userId: { type: Types.ObjectId, ref: "User", required: true },
    text: { type: String, required: true, maxlength: 1000 },
  },
  { timestamps: true },
);
messageSchema.index({ groupId: 1, _id: -1 });
export const MessageModel = model("Message", messageSchema);
