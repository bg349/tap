import { test } from "node:test";
import assert from "node:assert/strict";
import { parseWordle } from "../src/lib/providers/wordle/parse";

test("parses a solved hard-mode share", () => {
  const r = parseWordle("Wordle 1,700 3/6*\n\n⬛🟨⬛⬛⬛\n🟩🟩⬛🟨⬛\n🟩🟩🟩🟩🟩");
  assert.deepEqual(r, { number: 1700, guesses: 3, hard: true, rows: ["byb bb".replace(" ", ""), "ggbyb", "ggggg"] });
});
test("parses a failed puzzle", () => {
  const row = "⬛⬛🟨⬛⬛\n";
  const r = parseWordle(`Wordle 1701 X/6\n\n${row.repeat(6)}`);
  assert.equal(r?.guesses, null);
  assert.equal(r?.rows.length, 6);
});
test("rejects junk and mismatched grids", () => {
  assert.equal(parseWordle("hello"), null);
  assert.equal(parseWordle("Wordle 1700 2/6\n🟩🟩🟩🟩🟩"), null);
  assert.equal(parseWordle("Wordle 1700 1/6\n🟩🟩🟩🟩⬛"), null);
});
