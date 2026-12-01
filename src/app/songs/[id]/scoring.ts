export type Stats = {
  score: number;
  combo: number;
  maxCombo: number;
  incorrect: number;
  missed: number;
}

export function newStats(): Stats{
  return { score: 0, combo: 0, maxCombo: 0, incorrect: 0, missed: 0 };
}

export type Rating = "Perfect" | "Great" | "Good" | "Bad";

const POINTS: Record<Rating, number> = { Perfect: 100, Great: 50, Good: 25, Bad: 10 };

// distance: seconds between the press and the note, ignoring direction
export function rate(distance: number): Rating {
  if (distance <= 0.05) return "Perfect";
  if (distance <= 0.075) return "Great";
  if (distance <= 0.1) return "Good";
  return "Bad";
}

// offset: press time minus note time, so negative means early
export function timing(offset: number) {
  if (rate(Math.abs(offset)) === "Perfect") return "Perfect";
  return offset < 0 ? "Early" : "Late";
}

export function hit(stats: Stats, distance: number){
  stats.combo += 1;
  stats.maxCombo = Math.max(stats.maxCombo, stats.combo);

  const multiplier = Math.min(4, 1 + Math.floor(stats.combo / 10));

  stats.score += POINTS[rate(distance)] * multiplier;
}


export function miss(stats: Stats){
  stats.combo = 0;
  stats.missed += 1;
}

export function wrong(stats: Stats){
  stats.combo = 0;
  stats.score = Math.max(stats.score - 25, 0);
  stats.incorrect += 1;
}

export type Grade = "PP" | "S" | "A" | "B" | "C" | "D" | "F";

export function accuracy(notesHit: number, notesMissed: number): number {
  const judged = notesHit + notesMissed;
  return judged ? (notesHit / judged) * 100 : 100;
}

export function grade(accuracy: number): Grade {
  if (accuracy >= 100) return "PP";
  if (accuracy >= 95) return "S";
  if (accuracy >= 90) return "A";
  if (accuracy >= 80) return "B";
  if (accuracy >= 70) return "C";
  if (accuracy >= 60) return "D";
  return "F";
}
