// Every other live app through the code panel, each against a fake version of its own service:
// typo, started while the service is rate limiting, code not there yet, rate limited mid-check, then success.
//   node tests/e2e/apps-code-step.mjs [--no-build]   (pictures go to /tmp/code-step/)
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdirSync, readFileSync } from "node:fs";
import { startMock, sessionCookie, ME } from "./mock-supabase.mjs";
import { startFakeServices, CODE } from "./fake-services.mjs";

const MOCK_PORT = 54331, APP_PORT = 3197, FAKE_PORT = 54398;
const APP = `http://localhost:${APP_PORT}`, MOCK = `http://127.0.0.1:${MOCK_PORT}`, FAKE = `http://127.0.0.1:${FAKE_PORT}`;
const NOW = Date.parse("2026-12-25T00:00:00Z");
const OUT = "/tmp/code-step"; mkdirSync(OUT, { recursive: true });
const rel = readFileSync(new URL("../../src/lib/changelog.ts", import.meta.url), "utf8");
const VERSION = rel.slice(rel.indexOf("export const RELEASES")).match(/version: "([\d.]+)"/)?.[1] ?? "";
const env = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: MOCK, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "mock-publishable-key", NEXT_PUBLIC_SITE_URL: APP,
  CRON_SECRET: "mock-cron-secret", NEXT_TELEMETRY_DISABLED: "1", PROOF_BUSY_MS: "3000", UPSTREAM_PAUSE_MS: "3000", EXTRA_LINKS_ENABLED: "1", FAKE_HOSTS_PORT: String(FAKE_PORT),
};
delete env.INSTANT_LINK;

const APPS = [
  { id: "lichess", name: "Lichess", find: "Lichess", ok: "ada_li", typo: "nobody_li" },
  { id: "letterboxd", name: "Letterboxd", find: "Letterboxd", ok: "ada_lb", typo: "nobody_lb" },
  { id: "duolingo", name: "Duolingo", find: "Duolingo", ok: "ada_du", typo: "nobody_du" },
  { id: "roblox", name: "Roblox", find: "Roblox", ok: "ada_rb", typo: "nobody_rb" },
  { id: "youtube", name: "YouTube", find: "YouTube", ok: "@adachannel", typo: "@nobodychan" },
  { id: "bluesky", name: "Bluesky", find: "Bluesky", ok: "ada.bsky.social", typo: "nobody.bsky.social" },
  { id: "mastodon", name: "Mastodon", find: "Mastodon", ok: "ada@mastodon.social", typo: "nobody@mastodon.social" },
  { id: "listenbrainz", name: "ListenBrainz", find: "ListenBrainz", ok: "ada_lbz", typo: "nobody_lbz" },
];
const failures = [];
const ok = (cond, what) => { if (!cond) { failures.push(what); console.log("  ✗", what); } else console.log("  ✓", what); };
const set = (app, q) => fetch(`${FAKE}/__app?app=${app}&${q}`);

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
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, timezoneId: "Pacific/Honolulu", baseURL: APP });
  const c = sessionCookie(ME);
  await ctx.addCookies([{ name: c.name, value: c.value, url: APP }, { name: "tap_onboarded", value: "1", url: APP }, { name: "tap_tz", value: "Pacific/Honolulu", url: APP }]);
  await ctx.addInitScript((v) => { try { localStorage.setItem("tap_seen_version", v); } catch { /* ignore */ } }, VERSION);
  await ctx.clock.setFixedTime(NOW);
  const pg = await ctx.newPage();
  const errors = []; pg.on("pageerror", (e) => errors.push(e.message)); pg.setDefaultTimeout(8000);

  for (const a of APPS) {
    console.log(`\n== ${a.name} ==`);
    await fetch(`${MOCK}/__reset?now=${NOW}`);
    await fetch(`${MOCK}/__drop?source=${a.id}`);
    await set(a.id, "bio=hello&limit=0");
    const field = () => pg.locator(`#acct-${a.id}:visible`);
    const open = async () => { await pg.goto(`/account?find=${encodeURIComponent(a.find)}`); await field().waitFor({ timeout: 6000 }).catch(async (e) => { console.log("   page:", (await pg.locator("body").innerText()).slice(0, 400).replace(/\n+/g, " | ")); throw e; }); };
    const say = (re, t = 8000) => pg.getByText(re).first().waitFor({ timeout: t }).then(() => true, () => false);
    const start = () => pg.getByRole("button", { name: /^get a (new )?code$/i }).first().click();

    await open(); await field().fill(a.typo); await start();
    ok(await say(/doesn't exist/), "typo: told the username doesn't exist");
    ok(!(await pg.getByTestId("proof-panel").count()), "typo: no code issued");

    // Started while the service is rate limiting: the link must still get its code, with no complaint about the username.
    await set(a.id, "limit=1");
    await field().fill(a.ok); await start();
    const panel = pg.getByTestId("proof-panel");
    ok(await panel.waitFor({ timeout: 8000 }).then(() => true, () => false), "started during a rate limit: still gets its code");
    ok(await panel.getByText(CODE).count() === 1, "code shown");
    await set(a.id, "limit=0"); await pg.waitForTimeout(4000);

    await panel.getByRole("button", { name: "Check now" }).click();
    ok(await say(/couldn't see your code/), "code not there yet: says so");

    await set(a.id, "limit=1");
    await panel.getByRole("button", { name: "Check now" }).click();
    ok(await say(new RegExp(`${a.name} is busy right now`)), "rate limited: 'busy right now, keeps trying'");
    ok(await panel.getByRole("alert").count() === 0, "rate limited: not shown as an error");
    ok(!(await panel.innerText()).match(/doesn't exist|couldn't see your code/), "rate limited: never reads as a wrong code or missing username");
    if (["lichess", "youtube"].includes(a.id)) await pg.screenshot({ path: `${OUT}/busy-${a.id}.png` });

    await set(a.id, `limit=0&bio=${encodeURIComponent("hi " + CODE)}`);
    await pg.waitForTimeout(4000);
    await pg.evaluate(() => window.dispatchEvent(new Event("focus")));
    let done = await pg.getByText("Ownership confirmed.").waitFor({ timeout: 6000 }).then(() => true, () => false);
    for (let i = 0; !done && i < 3; i++) { // the 15-second gap between returns may hold the automatic look back; the button never waits
      const b = pg.getByRole("button", { name: "Check now" });
      if (await b.count()) await b.click().catch(() => {});
      done = await pg.getByText("Ownership confirmed.").waitFor({ timeout: 6000 }).then(() => true, () => false);
    }
    ok(done, "success: verified once the code is in place");
  }
  ok(errors.length === 0, `no page errors (${errors.join("; ")})`);
  await browser.close();
} finally {
  try { process.kill(-sv.pid, "SIGTERM"); } catch { /* gone */ }
  mock.close(); fake.close();
}
const bad = log.split("\n").filter((l) => /⨯|Error:|digest/i.test(l) && !/ECONNREFUSED/.test(l) && !/rate limit/i.test(l));
if (bad.length) { console.log("server errors:\n" + bad.slice(0, 12).join("\n")); failures.push("server logged errors"); }
console.log(failures.length ? `\nFAILED (${failures.length})\n - ${failures.join("\n - ")}` : "\nAll apps passed.");
process.exit(failures.length ? 1 : 0);
