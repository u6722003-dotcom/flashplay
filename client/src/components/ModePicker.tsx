import { GAME_LABEL, type GameMode } from "@/lib/api";

const HINT: Record<GameMode, string> = {
  choice: "Pick the right one of 4 answers.",
  blank: "Type what is missing from a sentence.",
  match: "Pair each question with its answer.",
};

export function ModePicker({ value, onChange }: { value: GameMode; onChange: (mode: GameMode) => void }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 font-semibold">Which game?</legend>
      <div className="grid gap-3 sm:grid-cols-3">
        {(Object.keys(GAME_LABEL) as GameMode[]).map((mode) => (
          <label
            key={mode}
            className="flex cursor-pointer gap-3 rounded-lg border-2 border-ink bg-white p-3 has-checked:bg-banana has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-cobalt"
          >
            <input type="radio" name="mode" value={mode} checked={value === mode} onChange={() => onChange(mode)} className="mt-1 size-4 shrink-0 accent-ink" />
            <span>
              <span className="block font-bold">{GAME_LABEL[mode]}</span>
              <span className="text-sm">{HINT[mode]}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
