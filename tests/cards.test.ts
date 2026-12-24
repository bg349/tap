import { test } from "node:test";
import assert from "node:assert/strict";
import { hoursMilestone, streakMark, repeatCount } from "../src/lib/providers/milestones.ts";
import { joinLink } from "../src/components/social/OpenLink.tsx";

test("hoursMilestone: only a mark crossed during the recent stretch", () => {
  assert.equal(hoursMilestone(101 * 60, 5 * 60), 100);
  assert.equal(hoursMilestone(110 * 60, 5 * 60), null); // passed long ago
  assert.equal(hoursMilestone(100 * 60, 2 * 60), 100); // lands exactly on the mark
  assert.equal(hoursMilestone(99 * 60, 5 * 60), null);
  assert.equal(hoursMilestone(260 * 60, 300 * 60), 250); // recent > total is clamped, highest mark crossed
  assert.equal(hoursMilestone(0, 0), null);
});

test("streakMark: exact marks only", () => {
  assert.equal(streakMark(30), 30);
  assert.equal(streakMark(31), null);
  assert.equal(streakMark(0), null);
});

test("repeatCount: 3+ of the newest song", () => {
  const t = (title: string, artist = "A") => ({ title, artist });
  assert.equal(repeatCount([t("x"), t("y"), t("X"), t("x")]), 3);
  assert.equal(repeatCount([t("x"), t("x"), t("y")]), null);
  assert.equal(repeatCount([]), null);
});

test("join link: ListenBrainz tracks open on https hosts we trust, nothing else", () => {
  assert.ok(joinLink({ url: "https://musicbrainz.org/recording/abc" }));
  assert.equal(joinLink({ url: "https://evil.example/x" }), null);
  assert.equal(joinLink({ url: "http://musicbrainz.org/recording/abc" }), null);
});
