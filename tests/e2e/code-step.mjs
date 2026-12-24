// The "put the code in your profile" step, walked as a non-technical person on a phone.
//   node tests/e2e/code-step.mjs [--no-build]   (pictures go to /tmp/code-step/)
// Uses the fake database plus a fake chess.com whose Location box this script edits, exactly like a person would.
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { mkdirSync, readFileSync } from "node:fs";
import { startMock, sessionCookie, ME } from "./mock-supabase.mjs";

const MOCK_PORT = 54331, APP_PORT = 3197, CHESS_PORT = 54399;
const APP = `http://localhost:${APP_PORT}`, MOCK = `http://127.0.0.1:${MOCK_PORT}`;
const NOW = Date.parse("2026-12-25T00:00:00Z");
const OUT = "/tmp/code-step"; mkdirSync(OUT, { recursive: true });
const env = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: MOCK, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "mock-publishable-key", NEXT_PUBLIC_SITE_URL: APP,
  CRON_SECRET: "mock-cron-secret", NEXT_TELEMETRY_DISABLED: "1", CHESSCOM_API_BASE: `http://127.0.0.1:${CHESS_PORT}`, PROOF_BUSY_MS: "3000", UPSTREAM_PAUSE_MS: "3000",
};
for (const k of ["INSTANT_LINK", "EXTRA_LINKS_ENABLED"]) delete env[k];

const rel = readFileSync(new URL("../../src/lib/changelog.ts", import.meta.url), "utf8");
const VERSION = rel.slice(rel.indexOf("export const RELEASES")).match(/version: "([\d.]+)"/)?.[1] ?? "";
const failures = [];
const ok = (cond, what) => { if (!cond) { failures.push(what); console.log("  ✗", what); } else console.log("  ✓", what); };

// A fake chess.com: the Location box is whatever this script last set.
let location = "Honolulu";
let limited = false;
const m0 = (p) => /^\/player\//.test(p);
const chess = createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  if (u.pathname === "/__limit") { limited = u.searchParams.get("v") === "1"; res.end("ok"); return; }
  if (limited && m0(u.pathname)) { res.writeHead(429, { "retry-after": "3" }); res.end("{}"); return; }
  if (u.pathname === "/__loc") { location = u.searchParams.get("v") ?? ""; res.end("ok"); return; }
  const m = u.pathname.match(/^\/player\/([^/]+)$/);
  if (m && !m[1].startsWith("nobody")) { res.setHeader("content-type", "application/json"); res.end(JSON.stringify({ username: m[1], player_id: 1, location, status: "basic", joined: 1, last_online: 1 })); return; }
  if (/^\/player\/[^/]+\/stats$/.test(u.pathname) && !u.pathname.includes("nobody")) { res.setHeader("content-type", "application/json"); res.end("{}"); return; }
  res.statusCode = 404; res.end("{}");
});
const setLoc = (v) => fetch(`http://127.0.0.1:${CHESS_PORT}/__loc?v=${encodeURIComponent(v)}`);

const { chromium } = (() => { for (const p of ["playwright", "/opt/node-tools/node_modules/playwright"]) { try { return createRequire(import.meta.url)(p); } catch { /* next */ } } throw new Error("no playwright"); })();

if (!process.argv.includes("--no-build")) {
  console.log("Building against the fake database…");
  spawnSync("rm", ["-rf", ".next"]);
  const b = spawnSync("npx", ["next", "build"], { env, stdio: "pipe", encoding: "utf8" });
  if (b.status !== 0) { console.log(b.stdout.slice(-3000), b.stderr.slice(-2000)); process.exit(1); }
}
await new Promise((r) => chess.listen(CHESS_PORT, "127.0.0.1", r));
const mock = await startMock(MOCK_PORT);
let log = "";
const sv = spawn("npx", ["next", "start", "-p", String(APP_PORT)], { env: { ...env, FAKE_NOW: String(NOW), NODE_OPTIONS: `--require ${new URL("./fake-clock.cjs", import.meta.url).pathname}` }, stdio: "pipe", detached: true });
sv.stdout.on("data", (d) => (log += d)); sv.stderr.on("data", (d) => (log += d));
try {
  for (let i = 0; i < 60; i++) { if (await fetch(`${APP}/login`).then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 500)); }
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const reset = () => fetch(`${MOCK}/__reset?now=${NOW}`);

  for (const scheme of ["light", "dark"]) {
    console.log(`\n== phone, ${scheme} ==`);
    await reset(); await setLoc("Honolulu");
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, colorScheme: scheme, timezoneId: "Pacific/Honolulu", baseURL: APP, permissions: ["clipboard-read", "clipboard-write"] });
    const c = sessionCookie(ME);
    await ctx.addCookies([{ name: c.name, value: c.value, url: APP }, { name: "tap_onboarded", value: "1", url: APP }, { name: "tap_tz", value: "Pacific/Honolulu", url: APP }]);
    await ctx.addInitScript((v) => { try { localStorage.setItem("tap_seen_version", v); } catch { /* ignore */ } }, VERSION);
    await ctx.clock.setFixedTime(NOW);
    const pg = await ctx.newPage();
    const errors = [];
    pg.on("pageerror", (e) => errors.push(e.message));
    pg.setDefaultTimeout(8000);
    const toChess = async () => { await pg.goto("/account?find=chess.com"); await pg.locator("#acct-chesscom:visible").waitFor(); console.log("   inputs:", await pg.evaluate(() => [...document.querySelectorAll("#acct-chesscom")].map((e) => e.closest("section")?.parentElement?.className + "|" + (e.offsetParent ? "vis" : "hid")).join(" ; "))); };
    const say = async (re) => pg.getByText(re).first().waitFor({ timeout: 8000 }).then(() => true, () => false);

    // 1. A typo is caught before any code is handed out.
    await toChess();
    await pg.locator("#acct-chesscom:visible").fill("nobody_here");
    await pg.getByRole("button", { name: /get a code/i }).click();
    ok(await say(/doesn't exist\. Check the spelling/), "typo: told at once that the username doesn't exist, no code issued");
    ok(!(await pg.getByTestId("proof-panel").count()), "typo: no code panel shown");

    // 2. The right username: code, steps, a waiting message.
    await pg.locator("#acct-chesscom:visible").fill("ada_l2");
    await pg.getByRole("button", { name: /get a code/i }).click();
    await pg.getByTestId("proof-panel").waitFor({ timeout: 6000 }).catch(async () => { console.log("   page says:", (await pg.locator("main").innerText()).slice(0, 600).replace(/\n+/g, " | ")); throw new Error("no panel"); });
    const panel = pg.getByTestId("proof-panel");
    ok(await panel.getByText("TAP-ABCD-1234").count() === 1, "code shown");
    ok(await panel.getByText(/Details section/).count() === 1, "chess.com: points at Profile → Details");
    ok(await panel.getByText(/Waiting for your code/).count() === 1, "says it is waiting and checks by itself");
    await panel.scrollIntoViewIfNeeded(); await pg.waitForTimeout(1500);
    await pg.screenshot({ path: `${OUT}/panel-${scheme}.png`, fullPage: false });

    // 3. One tap copies the code and opens the right page.
    const popup = pg.waitForEvent("popup").catch(() => null);
    await panel.getByRole("link", { name: /copy code and open chess\.com/i }).click();
    const pop = await popup; await pop?.close().catch(() => {});
    const clip = await pg.evaluate(() => navigator.clipboard.readText()).catch(() => "");
    ok(clip === "TAP-ABCD-1234", `copy-and-open puts the code on the clipboard (got "${clip}")`);

    // 4. Wrong things in the box, each with its own plain message.
    await setLoc("Honolulu TAP-ABCD");
    await panel.getByRole("button", { name: "Check now" }).click();
    ok(await say(/start of your code on Chess\.com, but not all of it/), "partly pasted: says so");
    await setLoc("Honolulu TAP-ZZZZ-9999");
    await panel.getByRole("button", { name: "Check now" }).click();
    ok(await say(/older Tap code/), "older code: says so");
    await setLoc("Honolulu");
    await panel.getByRole("button", { name: "Check now" }).click();
    ok(await say(/couldn't see your code/), "not saved yet: says so, mentions pressing save");
    await pg.screenshot({ path: `${OUT}/panel-error-${scheme}.png` });

    // 4b. chess.com says "slow down": that is never shown as a wrong code or a missing username.
    await fetch(`http://127.0.0.1:${CHESS_PORT}/__limit?v=1`);
    await panel.getByRole("button", { name: "Check now" }).click();
    ok(await say(/Chess\.com is busy right now/), "rate limited: says Chess.com is busy and Tap keeps trying");
    ok(await panel.getByRole("alert").count() === 0, "rate limited: no error shown");
    await pg.screenshot({ path: `${OUT}/panel-busy-${scheme}.png` });
    await fetch(`http://127.0.0.1:${CHESS_PORT}/__limit?v=0`);
    await pg.waitForTimeout(4000);

    // 5. The person saves it in the other app and just comes back: Tap notices by itself.
    await setLoc("Honolulu TAP-ABCD-1234");
    await pg.evaluate(() => window.dispatchEvent(new Event("focus")));
    const verified = await pg.getByText("Verified", { exact: true }).first().waitFor({ timeout: 25000 }).then(() => true, () => false);
    ok(verified, "coming back verifies by itself, no button pressed");
    ok(!(await pg.getByTestId("proof-panel").count()), "panel goes away once verified");
    ok(await pg.getByText("Ownership confirmed.").count() === 1, "says ownership confirmed");
    await pg.screenshot({ path: `${OUT}/verified-${scheme}.png` });

    // 6. Leaving and returning days later: the code timed out.
    await reset(); await setLoc("Honolulu");
    await toChess();
    await pg.locator("#acct-chesscom:visible").fill("ada_l2");
    await pg.getByRole("button", { name: /get a code/i }).click();
    await pg.getByTestId("proof-panel").waitFor();
    await fetch(`${MOCK}/__expire`);
    await toChess();
    ok(await say(/Your code timed out/), "days later: calm 'code timed out' box");
    ok(!(await pg.getByTestId("proof-panel").count()), "days later: no stale code shown");
    await pg.waitForTimeout(2500); await pg.screenshot({ path: `${OUT}/expired-${scheme}.png` });
    await pg.getByRole("button", { name: "Get a new code" }).click();
    await pg.getByTestId("proof-panel").waitFor();
    ok(await pg.getByTestId("proof-panel").getByText("TAP-ABCD-1234").count() === 1, "one tap gets a fresh code for the same username");

    // 7. Home: one calm, dismissible reminder, and only in the app.
    await fetch(`${MOCK}/__expire`);
    await pg.goto("/");
    const card = pg.getByTestId("finish-link");
    ok(await card.waitFor({ timeout: 8000 }).then(() => true, () => false), "home: a reminder to finish linking Chess.com");
    ok(/timed out/.test(await card.innerText()), "home: reminder says the code timed out");
    await pg.waitForTimeout(3000); await pg.screenshot({ path: `${OUT}/home-nudge-${scheme}.png` });
    await card.getByRole("button", { name: "Not now" }).click();
    await pg.waitForTimeout(600);
    await pg.goto("/");
    await pg.waitForLoadState("networkidle").catch(() => {});
    ok(!(await pg.getByTestId("finish-link").count()), "home: 'Not now' keeps it away");
    ok(errors.length === 0, `no page errors (${errors.join("; ")})`);
    await ctx.close();
  }
  await browser.close();
} finally {
  try { process.kill(-sv.pid, "SIGTERM"); } catch { /* gone */ }
  mock.close(); chess.close();
}
const bad = log.split("\n").filter((l) => /⨯|Error:|digest/i.test(l) && !/ECONNREFUSED/.test(l));
if (bad.length) { console.log("server errors:\n" + bad.slice(0, 10).join("\n")); failures.push("server logged errors"); }
console.log(failures.length ? `\nFAILED (${failures.length})\n - ${failures.join("\n - ")}` : "\nAll code-step checks passed.");
process.exit(failures.length ? 1 : 0);
