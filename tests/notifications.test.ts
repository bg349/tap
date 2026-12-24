import test from "node:test";
import assert from "node:assert/strict";
import { notificationTarget } from "../src/lib/notifications/target";

test("notification taps open exactly the thing they mention", () => {
  assert.equal(notificationTarget({ type: "reaction", itemExists: true, itemId: "abc" }), "/p/abc");
  assert.equal(notificationTarget({ type: "comment", itemExists: true, itemId: "abc" }), "/p/abc");
  assert.equal(notificationTarget({ type: "friend_accepted", handle: "ana", itemExists: false }), "/u/ana");
  assert.equal(notificationTarget({ type: "tapcap", itemExists: false }), "/tapcap");
  assert.equal(notificationTarget({ type: "friend_request", itemExists: false }), "/notifications");
});

test("a deleted or hidden post falls back to the list", () => {
  assert.equal(notificationTarget({ type: "reaction", itemExists: false, itemId: "abc" }), "/notifications");
  assert.equal(notificationTarget({ type: "comment", itemExists: false, itemId: null }), "/notifications");
  assert.equal(notificationTarget({ type: "friend_accepted", handle: null, itemExists: false }), "/notifications");
});
