import type { UserCard } from "@/lib/api";
import { Avatar } from "./Avatar";
import { listBox } from "./styles";

// Check boxes for choosing several friends.
export function FriendPicker({ friends, chosen, onChange, legend }: { friends: UserCard[]; chosen: string[]; onChange: (ids: string[]) => void; legend: string }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">{legend}</legend>
      <div className={`${listBox} max-h-72 overflow-y-auto`}>
        {friends.map((f) => (
          <label key={f.id} className="flex min-h-14 cursor-pointer items-center gap-3 px-4 py-2 has-checked:bg-banana/40">
            <input
              type="checkbox"
              checked={chosen.includes(f.id)}
              onChange={(e) => onChange(e.target.checked ? [...chosen, f.id] : chosen.filter((id) => id !== f.id))}
              className="size-5 accent-ink"
            />
            <Avatar user={f} />
            <span className="min-w-0">
              <span className="block font-medium">{f.name}</span>
              <span className="block text-sm break-all text-zinc-600">@{f.username}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
