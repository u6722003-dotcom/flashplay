import type { AvatarColor, UserCard } from "@/lib/api";

export const AVATAR_CLASS: Record<AvatarColor, string> = {
  cobalt: "bg-cobalt text-white",
  banana: "bg-banana text-ink",
  green: "bg-green-700 text-white",
  red: "bg-red-700 text-white",
  purple: "bg-purple-700 text-white",
  teal: "bg-teal-700 text-white",
};

// A circle with the person's initials. Decorative: the name is always next to it.
export function Avatar({ user, large = false }: { user: Pick<UserCard, "name" | "avatarColor">; large?: boolean }) {
  const initials = user.name.trim().split(/\s+/).slice(0, 2).map((w) => [...w][0]).join("").toUpperCase();
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center rounded-full border-2 border-ink font-bold ${large ? "size-16 text-xl" : "size-9 text-sm"} ${AVATAR_CLASS[user.avatarColor]}`}
    >
      {initials}
    </span>
  );
}
