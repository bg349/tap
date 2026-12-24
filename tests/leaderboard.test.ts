import test from "node:test";
import assert from "node:assert/strict";
import { competitionRanks } from "../src/lib/social/rank";

test("equal scores share a rank and the next rank skips", () => {
  assert.deepEqual(competitionRanks([9, 5, 5, 2]), [1, 2, 2, 4]);
  assert.deepEqual(competitionRanks([3, 3, 3]), [1, 1, 1]);
  assert.deepEqual(competitionRanks([]), []);
  assert.deepEqual(competitionRanks([4]), [1]);
});
