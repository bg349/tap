/** Standard competition ranks ("1, 2, 2, 4"): equal scores share a rank. Input must be sorted high to low. */
export function competitionRanks(scores: number[]): number[] {
  const out: number[] = [];
  scores.forEach((s, i) => out.push(i > 0 && s === scores[i - 1] ? out[i - 1] : i + 1));
  return out;
}
