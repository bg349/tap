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

import { isPrivatePath, safeNext } from "../src/lib/auth/next";

test("safeNext only lets same-site paths through", () => {
  for (const ok of ["/", "/p/abc", "/u/ana?x=1", "/notifications#settings", "/n/3f2b8c1e-aaaa-bbbb-cccc-000000000000"]) assert.equal(safeNext(ok), ok);
  for (const bad of [null, "", "p/abc", "//evil.com", "/\\evil.com", "/\t/evil.com", "/\n/evil.com", "https://evil.com", "javascript:alert(1)", "/ok\\@evil.com", "/login", "/signup", "/auth/confirm?next=/", "/onboarding", "/reset-password", "/" + "a".repeat(600)]) {
    assert.equal(safeNext(bad as string | null), null, String(bad));
  }
});

test("only signed-in pages are remembered", () => {
  for (const p of ["/p/x", "/u/ana", "/n/x", "/notifications", "/tapcap", "/invite", "/groups/g1"]) assert.equal(isPrivatePath(p), true, p);
  for (const p of ["/", "/invite/ana", "/circle/abc", "/help", "/login", "/profile", "/api/push/send"]) assert.equal(isPrivatePath(p), false, p);
});
