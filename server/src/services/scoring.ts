// Scoring rules (F6, docs/data-model.md). Kept in one place so they are easy to test and
// to explain: points never go negative, and a wrong answer only ends the streak.
export const POINTS_CORRECT = 10;
export const STREAK_BONUS = 5;
export const STREAK_BONUS_FROM = 3; // the 3rd correct answer in a row is the first with a bonus

// `streakBefore` = correct answers in a row just before this one.
export function scoreAnswer(correct: boolean, streakBefore: number) {
  if (!correct) return { points: 0, streak: 0 };
  const streak = streakBefore + 1;
  const bonus = streak >= STREAK_BONUS_FROM ? STREAK_BONUS : 0;
  return { points: POINTS_CORRECT + bonus, streak };
}

// Whole-number percentage, used for the deck's best score.
export function percentage(score: number, total: number) {
  return total === 0 ? 0 : Math.round((score / total) * 100);
}
