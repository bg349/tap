// "Sign in with Lichess / Mastodon" (one-tap proof of ownership) against fake versions of both services.
//   node tests/e2e/one-tap.mjs [--no-build]   (pictures go to /tmp/one-tap/)
// The browser is sent to the real hostnames (answered here by a stub), and Tap's own server calls are rewritten to the fakes.
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdirSync, readFileSync } from "node:fs";
import { startMock, sessionCookie, ME } from "./mock-supabase.mjs";
import { startFakeServices } from "./fake-services.mjs";

const MOCK_PORT = 54341, APP_PORT = 3196, FAKE_PORT = 54398;
const APP = `http://localhost:${APP_PORT}`, MOCK = `http://127.0.0.1:${MOCK_PORT}`, FAKE = `http://127.0.0.1:${FAKE_PORT}`;
const NOW = Date.parse("2026-12-25T00:00:00Z");
const OUT = "/tmp/one-tap"; mkdirSync(OUT, { recursive: true });
const rel = readFileSync(new URL("../../src/lib/changelog.ts", import.meta.url), "utf8");
const VERSION = rel.slice(rel.indexOf("export const RELEASES")).match(/version: "([\d.]+)"/)?.[1] ?? "";
const env = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: MOCK, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "mock-publishable-key", NEXT_PUBLIC_SITE_URL: APP,
  CRON_SECRET: "mock-cron-secret", NEXT_TELEMETRY_DISABLED: "1", EXTRA_LINKS_ENABLED: "1", FAKE_HOSTS_PORT: String(FAKE_PORT),
};
delete env.INSTANT_LINK; delete env.ONE_TAP;
const failures = [];
const ok = (cond, what) => { if (!cond) { failures.push(what); console.log("  ✗", what); } else console.log("  ✓", what); };
const calls = async () => (await fetch(`${FAKE}/__oauth`)).json();

const { chromium } = (() => { for (const p of ["playwright", "/opt/node-tools/node_modules/playwright"]) { try { return createRequire(import.meta.url)(p); } catch { /* next */ } } throw new Error("no playwright"); })();
if (!process.argv.includes("--no-build")) {
  console.log("Building against the fake database…");
  spawnSync("rm", ["-rf", ".next"]);
  const b = spawnSync("npx", ["next", "build"], { env, stdio: "pipe", encoding: "utf8" });
  if (b.status !== 0) { console.log(b.stdout.slice(-3000), b.stderr.slice(-2000)); process.exit(1); }
}
const fake = await startFakeServices(FAKE_PORT);
const mock = await startMock(MOCK_PORT);
let log = "";
const hooks = ["fake-clock.cjs", "fake-hosts.cjs"].map((f) => `--require ${new URL(`./${f}`, import.meta.url).pathname}`).join(" ");
const sv = spawn("npx", ["next", "start", "-p", String(APP_PORT)], { env: { ...env, FAKE_NOW: String(NOW), NODE_OPTIONS: hooks }, stdio: "pipe", detached: true });
sv.stdout.on("data", (d) => (log += d)); sv.stderr.on("data", (d) => (log += d));
try {
  for (let i = 0; i < 60; i++) { if (await fetch(`${APP}/login`).then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 500)); }
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, timezoneId: "Pacific/Honolulu", baseURL: APP });
  const c = sessionCookie(ME);
  await ctx.addCookies([{ name: c.name, value: c.value, url: APP }, { name: "tap_onboarded", value: "1", url: APP }, { name: "tap_tz", value: "Pacific/Honolulu", url: APP }]);
  await ctx.addInitScript((v) => { try { localStorage.setItem("tap_seen_version", v); } catch { /* ignore */ } }, VERSION);
  await ctx.clock.setFixedTime(NOW);
  const pg = await ctx.newPage();
  const errors = []; pg.on("pageerror", (e) => errors.push(e.message)); pg.setDefaultTimeout(8000);
  // The real service sites: the browser lands here when Tap sends the person away. Remember the address, show a stub.
  let landed = null;
  await pg.route(/^https:\/\/(lichess\.org|mastodon\.social)\//, (r) => { landed = new URL(r.request().url()); return r.fulfill({ status: 200, contentType: "text/html", body: "<p>service sign-in page</p>" }); });

  const reset = async (source) => { await fetch(`${MOCK}/__reset?now=${NOW}`); await fetch(`${MOCK}/__drop?source=${source}`); await fetch(`${FAKE}/__oauth?reset=1&challenge=`); landed = null; };
  const goStart = async (path) => { landed = null; await pg.goto(path).catch(() => {}); return landed; };
  const callback = async (path, qs) => { await pg.goto(`${path}?${qs}`); await pg.waitForURL(/\/account/); return new URL(pg.url()); };
  const card = (name) => pg.locator("section").filter({ hasText: new RegExp(`^${name}`) }).first();
  const shot = async (a, tag) => { await pg.waitForTimeout(1200); await card(a.name).screenshot({ path: `${OUT}/${a.id}-${tag}.png` }); };

  for (const a of [
    { id: "lichess", name: "Lichess", find: "Lichess", start: "/api/signin/lichess/start", cb: "/api/signin/lichess/callback", host: "lichess.org", account: "ada_li", button: /^Sign in with Lichess$/ },
    { id: "mastodon", name: "Mastodon", find: "Mastodon", start: "/api/signin/mastodon/start?server=mastodon.social", cb: "/api/signin/mastodon/callback", host: "mastodon.social", account: "ada@mastodon.social", button: /^Sign in with Mastodon$/ },
  ]) {
    console.log(`\n== ${a.name} ==`);
    await reset(a.id);
    await pg.goto(`/account?find=${a.find}`);
    ok(await pg.getByRole(a.id === "lichess" ? "link" : "button", { name: a.button }).first().waitFor({ timeout: 6000 }).then(() => true, () => false), "the sign-in button is on the card");
    ok(await pg.locator(`#acct-${a.id}:visible`).count() === 1, "the code step is still there as the fallback");
    await shot(a, "card");

    const to = await goStart(a.start);
    ok(Boolean(to) && to.host === a.host, `sent to ${a.host}'s own page`);
    const q = to?.searchParams;
    ok(q?.get("response_type") === "code" && q?.get("code_challenge_method") === "S256" && Boolean(q?.get("code_challenge")), "uses PKCE (S256)");
    ok(q?.get("redirect_uri") === `${APP}/api/signin/${a.id}/callback`, "returns to Tap's own callback");
    const scope = q?.get("scope");
    ok(a.id === "lichess" ? !scope : scope === "read:accounts", `asks for the least access (${scope ?? "no scope"})`);
    const state = q?.get("state") ?? "";
    await fetch(`${FAKE}/__oauth?challenge=${encodeURIComponent(q?.get("code_challenge") ?? "")}`);

    // A callback that doesn't carry the state we issued is refused, and nothing is linked.
    let back = await callback(a.cb, "code=good-code&state=forged");
    ok(back.searchParams.get("signin") === `${a.id}:state`, "forged state refused");
    ok(!(await calls()).some((x) => /token|app/.test(x.at) && !/mastodon app/.test(x.at)), "forged state: no token request made");
    await goStart(a.start); // the refusal cleared the cookie, so start again
    const q2 = landed?.searchParams; const state2 = q2?.get("state") ?? "";
    await fetch(`${FAKE}/__oauth?challenge=${encodeURIComponent(q2?.get("code_challenge") ?? "")}`);
    ok(state2 !== state, "each attempt gets a fresh state");

    // A code the service rejects: not linked.
    back = await callback(a.cb, `code=bad-code&state=${state2}`);
    ok(back.searchParams.get("signin") === `${a.id}:failed`, "rejected code: shows a failure");
    ok(await pg.locator("section", { hasText: `Your ${a.name}` }).getByText("Ownership confirmed.").count() === 0, "rejected code: not verified");
    await shot(a, "failed");

    // The real thing.
    await goStart(a.start);
    const q3 = landed?.searchParams; const state3 = q3?.get("state") ?? "";
    await fetch(`${FAKE}/__oauth?challenge=${encodeURIComponent(q3?.get("code_challenge") ?? "")}`);
    back = await callback(a.cb, `code=good-code&state=${state3}`);
    ok(back.searchParams.get("signin") === `${a.id}:ok`, "good sign-in comes back ok");
    ok(await pg.locator("section", { hasText: `Linked to ${a.account}` }).getByText("Ownership confirmed.").first().waitFor({ timeout: 6000 }).then(() => true, () => false), `linked as ${a.account} and verified`);
    ok((await pg.locator("body").innerText()).toLowerCase().includes(a.account), "shows the proven username");
    await shot(a, "done");
    const html = await pg.content();
    ok(!/secret_token|csecret/.test(html), "no access token or app secret reaches the page");
    const seen = await calls();
    ok(seen.some((x) => /revoke/.test(x.at)), "the access token is handed back (revoked) straight after");
    ok(seen.filter((x) => /account|verify/.test(x.at)).length === 1, "the username is read once");

    // Replaying the same callback does nothing (cookie is gone).
    back = await callback(a.cb, `code=good-code&state=${state3}`);
    ok(back.searchParams.get("signin") === `${a.id}:state`, "replayed callback refused");
  }

  console.log("\n== Mastodon server safety ==");
  await reset("mastodon");
  for (const bad of ["localhost", "127.0.0.1", "10.0.0.5", "internal.local", "", "not a server"]) {
    const to = await goStart(`/api/signin/mastodon/start?server=${encodeURIComponent(bad)}`);
    ok(!to && new URL(pg.url()).searchParams.get("signin") === "mastodon:server", `refuses server "${bad}"`);
  }
  ok((await calls()).length === 0, "no request was made to any refused server");
  const to = await goStart(`/api/signin/mastodon/start?server=${encodeURIComponent("@ada@mastodon.social")}`);
  ok(to?.host === "mastodon.social", "accepts a full address and uses its server");

  console.log("\n== Kill switch is documented in code, tested here by the build ==");
  ok(errors.length === 0, `no page errors (${errors.join("; ")})`);
  await browser.close();
} finally {
  try { process.kill(-sv.pid, "SIGTERM"); } catch { /* gone */ }
  mock.close(); fake.close();
}
const bad = log.split("\n").filter((l) => /⨯|Error:|digest/i.test(l) && !/ECONNREFUSED/.test(l));
if (bad.length) { console.log("server errors:\n" + bad.slice(0, 12).join("\n")); failures.push("server logged errors"); }
console.log(failures.length ? `\nFAILED (${failures.length})\n - ${failures.join("\n - ")}` : "\nAll sign-in checks passed.");
process.exit(failures.length ? 1 : 0);
