// Browser smoke checks: `npm run check`.
// Builds the app against an in-memory fake Supabase (never the real one), drives the main
// journeys on a phone and a desktop size, and fails on page errors, console errors, visible code
// or "undefined", failed same-origin requests and sideways scrolling.
//   npm run check                 full run (build + both sizes)
//   npm run check -- --no-build   reuse the last build (only if no code changed since)
//   npm run check -- --phone      only the phone size   (--desktop for the other)
//   npm run check -- --only=feed  only steps whose name contains "feed"
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const AXE_SOURCE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
import { startMock, sessionCookie, ME, NEWBIE } from "./mock-supabase.mjs";

const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const only = args.find((a) => a.startsWith("--only="))?.slice(7).toLowerCase();
const MOCK_PORT = 54321, APP_PORT = 3199, LATE_PORT = 3198;
const APP = `http://localhost:${APP_PORT}`, LATE = `http://localhost:${LATE_PORT}`;
// The app server believes it is 2 PM (HST) on one port and 8:30 PM on the other, to test the TapCap lock.
const AFTERNOON = Date.parse("2026-12-25T00:00:00Z"), EVENING = Date.parse("2026-12-25T06:30:00Z");
const env = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${MOCK_PORT}`,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "mock-publishable-key",
  NEXT_PUBLIC_SITE_URL: APP,
  CRON_SECRET: "mock-cron-secret",
  CHESSCOM_API_BASE: "http://127.0.0.1:54398/pub", // nothing listens here: the real chess.com is never called from tests
  NEXT_TELEMETRY_DISABLED: "1",
};
for (const k of ["WORDLE_ENABLED", "HEVY_ENABLED", "EXTRA_LINKS_ENABLED", "ANILIST_ENABLED", "INSTANT_LINK", "LASTFM_ENABLED", "XBL_API_KEY"]) delete env[k]; // test the app as a plain deploy

function loadPlaywright() {
  for (const p of ["playwright", "/opt/node-tools/node_modules/playwright", "playwright-core"]) {
    try { return createRequire(import.meta.url)(p); } catch { /* try next */ }
  }
  throw new Error("Playwright is not installed (it comes pre-installed in the cloud sandbox).");
}

// The newest release note's version, so the one-off "What's new" popup does not slow every page.
const releases = readFileSync(new URL("../../src/lib/changelog.ts", import.meta.url), "utf8");
const LATEST_VERSION = releases.slice(releases.indexOf("export const RELEASES")).match(/version: "([\d.]+)"/)?.[1] ?? "";
const failures = [];
const fail = (where, what) => { failures.push(`${where}: ${what}`); console.log(`  ✗ ${what}`); };

// Text that must never be visible to a person.
const JUNK = [
  [/\bundefined\b/i, "the word 'undefined'"], [/\bNaN\b/, "NaN"], [/\[object \w+\]/, "[object Object]"],
  [/Application error|Internal Server Error|This page couldn.t load|Unhandled Runtime Error/i, "an error page"],
  [/\b(const|let|var) \w+ ?=|=> ?[{(]|<\/?(div|span|script|svg)\b|\bfunction ?\(|\$RC\(|\$RS\(|self\.__next|\{"[a-z_]+":|import \{|console\.log/, "code on screen"],
  [/\bnull\b(?! ?(?:and|or))/i, "the word 'null'"],
];

export async function main() {
  if (!flag("--no-build")) {
    console.log("Building against the fake database…");
    spawnSync("rm", ["-rf", ".next"]); // never trust a half-finished earlier build
    const b = spawnSync("npx", ["next", "build"], { env, stdio: "pipe", encoding: "utf8" });
    if (b.status !== 0) { console.log(b.stdout.slice(-3000), b.stderr.slice(-2000)); throw new Error("build failed"); }
  }
  for (const port of [APP_PORT, LATE_PORT]) {
    if (await fetch(`http://localhost:${port}/login`).then(() => true, () => false)) throw new Error(`Something is already listening on port ${port}; stop it first.`);
  }
  const mock = await startMock(MOCK_PORT);
  const servers = [];
  let serverLog = "";
  const launch = (port, now) => {
    const sv = spawn("npx", ["next", "start", "-p", String(port)], {
      env: { ...env, FAKE_NOW: String(now), NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ""} --require ${new URL("./fake-clock.cjs", import.meta.url).pathname}` },
      stdio: "pipe", detached: true,
    });
    sv.stdout.on("data", (d) => (serverLog += d)); sv.stderr.on("data", (d) => (serverLog += d));
    servers.push(sv);
  };
  launch(APP_PORT, AFTERNOON); launch(LATE_PORT, EVENING);
  try {
    for (const port of [APP_PORT, LATE_PORT]) {
      let up = false;
      for (let i = 0; i < 60 && !up; i++) { up = await fetch(`http://localhost:${port}/login`).then((r) => r.ok, () => false); if (!up) await new Promise((r) => setTimeout(r, 500)); }
      if (!up) throw new Error(`the app did not start on port ${port}\n${serverLog.slice(-1500)}`);
    }
    const { chromium } = loadPlaywright();
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
    const sizes = [
      ...(flag("--desktop") ? [] : [["phone", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }]]),
      ...(flag("--phone") ? [] : [["desktop", { viewport: { width: 1280, height: 800 } }]]),
    ];
    for (const [label, opts] of sizes) {
      console.log(`\n== ${label} ==`);
      await journeys(browser, label, opts);
    }
    await browser.close();
    const st = await (await fetch(`http://127.0.0.1:${MOCK_PORT}/__state`)).json();
    const unknown = st.unknown.filter((u) => !/^rpc (push_|play_context|circle_invite_preview)/.test(u));
    if (unknown.length) console.log("\nnote: the app asked the fake database for things it does not model:", unknown.join(", "));
  } finally {
    for (const sv of servers) { try { process.kill(-sv.pid, "SIGTERM"); } catch { /* already gone */ } }
    mock.close();
  }
  const unexpected = serverLog.split("\n").filter((l) => /⨯|Error:|digest/i.test(l) && !/ECONNREFUSED|\[chesscom\] (TypeError: fetch failed|Error: chess.com unreachable)/.test(l));
  if (unexpected.length) { console.log("\nserver errors:\n" + unexpected.slice(0, 15).join("\n")); failures.push(`server logged ${unexpected.length} error line(s)`); }
  console.log(failures.length ? `\nFAILED (${failures.length}):\n - ${failures.join("\n - ")}` : "\nAll checks passed.");
  process.exitCode = failures.length ? 1 : 0;
}

const MOCK = `http://127.0.0.1:${MOCK_PORT}`;
const dbState = async () => (await (await fetch(`${MOCK}/__state`)).json()).db;

async function journeys(browser, label, opts) {
  const reset = (now, legacy = false) => fetch(`${MOCK}/__reset?now=${now ?? Date.now()}${legacy ? "&legacy=1" : ""}`);
  const mkCtx = async (signedIn, base = APP, now = AFTERNOON, who = ME, mood = "") => {
    const ctx = await browser.newContext({ ...opts, timezoneId: "Pacific/Honolulu", baseURL: base });
    if (signedIn) {
      const c = sessionCookie(who);
      await ctx.addCookies([{ name: c.name, value: c.value, url: base }, { name: "tap_onboarded", value: "1", url: base }, { name: "tap_tz", value: "Pacific/Honolulu", url: base }]);
    }
    await ctx.clock.setFixedTime(now); // the browser agrees with the app server about what time it is
    if (signedIn) await ctx.addInitScript((v) => { try { localStorage.setItem("tap_seen_version", v); } catch { /* ignore */ } }, LATEST_VERSION);
    ctx.setDefaultTimeout(6000);
    const page = await ctx.newPage();
    page.__errors = [];
    page.on("pageerror", (e) => page.__errors.push(`page error: ${e.message}`));
    page.on("console", (m) => { if (m.type() === "error" && !(mood === "sad" && /Failed to load resource.*500/.test(m.text())) && !/Failed to load resource.*(404|401|403|406)|favicon|realtime|WebSocket|service-worker|sw\.js|Manifest/i.test(m.text())) page.__errors.push(`console error: ${m.text().slice(0, 200)}`); });
    page.on("response", (r) => { if (r.status() >= 500 && r.url().startsWith(base)) page.__errors.push(`HTTP ${r.status()} on ${r.url().replace(base, "")}`); });
    return page;
  };
  const guard = async (page, name) => {
    await page.waitForLoadState("networkidle").catch(() => {});
    await page.waitForTimeout(250);
    const text = await page.evaluate(() => document.body.innerText);
    for (const [re, what] of JUNK) { const m = text.match(re); if (m) fail(`${label}/${name}`, `${what} is visible ("${text.slice(Math.max(0, m.index - 30), m.index + 40).replace(/\s+/g, " ")}")`); }
    const over = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
    if (over.sw > over.iw + 1) fail(`${label}/${name}`, `scrolls sideways (${over.sw}px wide in a ${over.iw}px window)`);
    for (const e of page.__errors.splice(0)) fail(`${label}/${name}`, e);
    await accessibility(page, `${label}/${name}`);
  };
  // Automated accessibility rules (names, labels, contrast, landmarks, duplicate ids...) on the page as it is now.
  const accessibility = async (page, where) => {
    if (process.env.A11Y === "0") return;
    for (const scheme of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme: scheme }); // every page is checked in both themes
    await page.addStyleTag({ content: "*,*::before,*::after{transition:none!important;animation:none!important}" }); // colours must be settled, not mid-fade
    await page.waitForTimeout(60);
    const found = await page.evaluate(async ([src, verbose]) => {
      if (!window.axe) (0, eval)(src);
      const r = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"] }, rules: { region: { enabled: false }, "landmark-one-main": { enabled: false } } });
      return r.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, v.nodes.length > 0 && verbose ? 30 : 3).map((n) => (verbose ? n.html.slice(0, 160) + " :: " : n.target.join(" ") + " :: ") + (n.any[0]?.message ?? n.failureSummary ?? "").slice(0, 110)), count: v.nodes.length }));
    }, [AXE_SOURCE, !!process.env.A11Y_VERBOSE]);
    for (const v of found) fail(where, `[a11y ${scheme}] ${v.id} (${v.impact}, ${v.count}x): ${v.help} -> ${v.nodes.join(" || ")}`);
    }
    await page.emulateMedia({ colorScheme: null });
  };
  const shots = async (page, name) => {
    if (!process.env.SHOTS) return;
    for (const scheme of ["light", "dark"]) { await page.emulateMedia({ colorScheme: scheme }); await page.waitForTimeout(150); await page.screenshot({ path: `${process.env.SHOTS}/${label}-${name}-${scheme}.png`, fullPage: true }); }
    await page.emulateMedia({ colorScheme: null });
  };
  // Opens a page; for signed-in people also closes the one-off "What's new" popup like a person would.
  const go = async (page, path) => {
    const r = await page.goto(path);
    await page.getByRole("dialog").getByRole("button", { name: /got it/i }).click({ timeout: 150 }).catch(() => {});
    return r;
  };
  const step = async (page, name, fn) => {
    if (only && !name.toLowerCase().includes(only)) return;
    console.log(`- ${name}`);
    try { await fn(); await guard(page, name); } catch (e) { fail(`${label}/${name}`, String(e.message).split("\n").slice(0,3).join(" | ")); await page.screenshot({ path: `/tmp/tap-check-${label}-${name.replace(/\W+/g, "-")}.png` }).catch(() => {}); page.__errors.length = 0; }
  };
  const expect = (cond, msg) => { if (!cond) throw new Error(msg); };

  // ---- signed out ----
  await reset(AFTERNOON);
  const anon = await mkCtx(false);
  await step(anon, "landing", async () => {
    await go(anon, "/");
    await anon.getByRole("heading", { level: 1 }).first().waitFor();
    expect(!(await anon.getByRole("dialog").count()), "a popup covers the landing page for a new visitor");
  });
  for (const [n, p] of [["login", "/login"], ["terms", "/terms"], ["privacy", "/privacy"], ["help", "/help"], ["forgot password", "/forgot-password"]]) {
    await step(anon, n, async () => { const r = await go(anon, p); expect(r.status() < 400, `HTTP ${r.status()}`); expect(!(await anon.getByRole("dialog").count()), "a popup covers the page for a new visitor"); });
  }
  await step(anon, "sign-up", async () => {
    await go(anon, "/signup");
    expect(!(await anon.getByRole("dialog").count()), "a popup covers the sign-up form");
    await anon.getByLabel("Email").fill("new@example.test");
    await anon.getByLabel("Password").fill("a-long-test-password-1");
    const un = anon.locator('input[name="chesscom"]'); if (await un.count()) await un.fill("hikaru");
    await anon.getByRole("button", { name: /create account/i }).click();
    await anon.waitForURL(/onboarding|check|welcome|\/$/, { timeout: 8000 });
  });
  await step(anon, "setup (onboarding)", async () => {
    await go(anon, "/onboarding");
    const h = anon.locator('input[name="handle"]');
    if (!(await h.count())) return; // already moved on
    await h.fill("newbie"); await anon.locator('input[name="display_name"]').fill("New Bee");
    await anon.getByRole("button", { name: /create my tap/i }).click();
    await anon.waitForTimeout(800);
  });
  await anon.context().close();

  // ---- opening a private link while signed out: sign in (or sign up) and land exactly there ----
  const scenario = async (name, fn) => {
    if (only && !name.toLowerCase().includes(only)) return;
    await reset(AFTERNOON);
    const pg = await mkCtx(false);
    await step(pg, name, () => fn(pg));
    await pg.context().close();
  };
  const fillLogin = async (pg) => {
    await pg.getByLabel("Email").fill("ada@example.test");
    await pg.getByLabel("Password").fill("a-long-test-password-1");
    await pg.getByRole("button", { name: /^sign in$/i }).click();
    await pg.waitForURL((u) => !/login/.test(u.pathname), { timeout: 10000 });
    expect(pg.url().startsWith(APP), `left the site (${pg.url()})`);
  };
  for (const [name, from] of [["push alert", "/notifications"], ["profile link", "/u/nova?x=1"], ["tapcap link", "/tapcap"]]) {
    await scenario(`return to ${name} after sign-in`, async (pg) => {
      await go(pg, from);
      await pg.waitForURL(/\/login/, { timeout: 8000 });
      await fillLogin(pg);
      const u = new URL(pg.url());
      expect(u.pathname + u.search === from, `landed on ${u.pathname + u.search}, wanted ${from}`);
    });
  }
  await scenario("return from a friend's invite after sign-in", async (pg) => {
    await go(pg, "/invite/nova");
    await pg.getByRole("link", { name: /already have an account/i }).click();
    await pg.waitForURL(/\/login/);
    await fillLogin(pg);
    expect(/^\/u\/nova/.test(new URL(pg.url()).pathname), `landed on ${pg.url()}`);
  });
  await scenario("a crafted link cannot leave the site", async (pg) => {
    await pg.context().addCookies([{ name: "tap_next", value: encodeURIComponent("//evil.example/x"), url: APP }]);
    await go(pg, "/login");
    await fillLogin(pg);
  });
  await scenario("email confirmation link lands where the person was headed", async (pg) => {
    await pg.goto("/auth/confirm?token_hash=abc&type=signup&next=%2Fu%2Fnova");
    expect(new URL(pg.url()).pathname === "/u/nova", `landed on ${pg.url()}`);
  });
  await scenario("email confirmation remembers a link opened earlier in this browser", async (pg) => {
    await go(pg, "/notifications");
    await pg.waitForURL(/\/login/);
    await pg.goto("/auth/confirm?token_hash=abc&type=signup&next=%2F");
    expect(new URL(pg.url()).pathname === "/notifications", `landed on ${pg.url()}`);
  });
  await scenario("a crafted confirmation link cannot leave the site", async (pg) => {
    await pg.goto("/auth/confirm?token_hash=abc&type=signup&next=%2F%2Fevil.example%2Fx");
    expect(pg.url().startsWith(APP), `left the site: ${pg.url()}`);
  });
  await scenario("new person keeps their link through sign-up and setup", async (pg) => {
    await go(pg, "/u/ada");
    await pg.waitForURL(/\/login/);
    await pg.getByRole("link", { name: /create one/i }).click();
    await pg.waitForURL(/signup/);
    await pg.getByLabel("Email").fill("new@example.test");
    await pg.getByLabel("Password").fill("a-long-test-password-1");
    await pg.getByRole("button", { name: /create account/i }).click();
    await pg.waitForURL(/onboarding/, { timeout: 10000 });
    await pg.locator('input[name="handle"]').fill("newbie");
    await pg.locator('input[name="display_name"]').fill("New Bee");
    await pg.getByRole("button", { name: /create my tap/i }).first().click();
    await pg.waitForURL((u) => /^\/u\/ada/.test(u.pathname), { timeout: 10000 });
  });

  await scenario("invited stranger: invite link, sign-up, setup, first friend step", async (pg) => {
    await go(pg, "/invite/ada");
    await pg.getByRole("link", { name: /create|sign up|join|get started|accept/i }).first().click();
    await pg.waitForURL(/signup/);
    await pg.getByLabel("Email").fill("invited@example.test");
    await pg.getByLabel("Password").fill("a-long-test-password-1");
    await pg.getByRole("button", { name: /create account/i }).click();
    await pg.waitForURL(/onboarding/, { timeout: 10000 });
    await pg.locator('input[name="handle"]').fill("guest1");
    await pg.locator('input[name="display_name"]').fill("Guest One");
    await pg.getByRole("button", { name: /create my tap/i }).first().click();
    await pg.waitForURL((u) => !/onboarding/.test(u.pathname), { timeout: 10000 });
    const u = new URL(pg.url());
    expect(/^\/(welcome|u\/ada)/.test(u.pathname), `invited person landed on ${u.pathname}${u.search}`);
    console.log("   invited person landed on", u.pathname + u.search);
    await pg.waitForLoadState("networkidle").catch(() => {});
    const text = await pg.locator("main:visible").first().innerText();
    console.log("   first screen:", text.replace(/\s+/g, " ").slice(0, 200));
  });

  // ---- signed in, 2 PM ----
  await reset(AFTERNOON);
  const me = await mkCtx(true);
  await step(me, "feed", async () => {
    await go(me, "/");
    await me.getByText(/Midnight City|Won vs rival99|Hades II/).first().waitFor({ timeout: 8000 });
    await me.getByText("Show older").first().waitFor({ timeout: 800 }).catch(() => {});
  });
  await step(me, "story", async () => {
    await go(me, "/");
    const story = me.getByRole("button", { name: /^View .* TapCap$|^View your story$/ }).first();
    await story.waitFor({ timeout: 8000 });
    await story.click();
    await me.getByRole("dialog").or(me.locator('[data-story-viewer], [role="dialog"], .story')).first().waitFor({ timeout: 4000 });
    await me.keyboard.press("Escape");
  });
  await step(me, "reaction", async () => {
    await go(me, "/");
    const before = (await dbState()).reactions.length;
    const bar = me.getByRole("group", { name: "Reactions" }).nth(1);
    await bar.waitFor({ timeout: 8000 });
    await bar.getByRole("button").first().click();
    await me.waitForTimeout(700);
    expect((await dbState()).reactions.length !== before, "tapping a reaction did not save it");
  });
  await step(me, "comment", async () => {
    await go(me, "/");
    const before = (await dbState()).comments.length;
    const box = me.getByLabel("Add a comment").first();
    if (!(await box.count())) await me.getByRole("button", { name: /comment/i }).first().click();
    await me.getByLabel("Add a comment").first().fill("Great stuff");
    await me.keyboard.press("Enter");
    await me.waitForTimeout(700);
    expect((await dbState()).comments.length === before + 1, "the comment did not save");
    await me.getByText("Great stuff").first().waitFor({ timeout: 4000 });
  });
  await step(me, "reaction refused: count slides back and says why", async () => {
    await go(me, "/");
    await fetch(`${MOCK}/__fail?write=reactions`);
    const bar = me.getByRole("group", { name: "Reactions" }).nth(1);
    await bar.waitFor({ timeout: 8000 });
    const first = bar.getByRole("button").first();
    const label = (await first.innerText()).replace(/\s+/g, " ");
    await first.click();
    await bar.getByRole("status").waitFor({ timeout: 4000 });
    await me.waitForTimeout(800);
    expect((await first.innerText()).replace(/\s+/g, " ") === label, "the refused reaction did not slide back");
    await fetch(`${MOCK}/__fail?clear=1`);
  });
  await step(me, "comment refused: draft stays, reason shown", async () => {
    await go(me, "/");
    await fetch(`${MOCK}/__fail?write=comments`);
    if (!(await me.getByLabel("Add a comment").count())) await me.getByRole("button", { name: /comment/i }).first().click();
    const box = me.getByLabel("Add a comment").first();
    await box.fill("Keep me please");
    await me.keyboard.press("Enter");
    await me.getByRole("alert").filter({ hasText: /Slow down/ }).first().waitFor({ timeout: 4000 });
    expect((await box.inputValue()) === "Keep me please", "the draft was lost after a refused comment");
    await fetch(`${MOCK}/__fail?clear=1`);
  });
  // The sticky "Live taps" pill floats over cards of either shade: its text must stay readable at every scroll position.
  await step(me, "home: sticky status pill readable at every scroll position", async () => {
    await go(me, "/");
    await me.waitForTimeout(1500);
    for (const scheme of ["light", "dark"]) {
      await me.emulateMedia({ colorScheme: scheme });
      await me.addStyleTag({ content: "*,*::before,*::after{transition:none!important;animation:none!important}" });
      const height = await me.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y < height; y += 120) {
        await me.evaluate((v) => window.scrollTo(0, v), y);
        const bad = await me.evaluate(async (src) => {
          if (!window.axe) (0, eval)(src);
          const r = await window.axe.run(document, { runOnly: ["color-contrast"] });
          return r.violations.flatMap((v) => v.nodes.map((n) => n.target.join(" ")));
        }, AXE_SOURCE);
        if (bad.length) { fail(`${label}/status pill`, `[${scheme}] low contrast at scroll ${y}px: ${bad.slice(0, 3).join(", ")}`); break; }
      }
    }
    await me.emulateMedia({ colorScheme: null });
    await me.evaluate(() => window.scrollTo(0, 0));
  });
  await step(me, "friend request", async () => {
    await go(me, "/friends");
    await me.getByText(/Eve Hollis/).first().waitFor({ timeout: 8000 });
    await me.getByRole("button", { name: /accept/i }).first().click();
    await me.waitForTimeout(800);
    expect((await dbState()).friendships.find((f) => f.id === "f4").status === "accepted", "accepting a friend request did not save");
  });
  await step(me, "circle", async () => { await go(me, "/groups"); await me.getByText(/Weekend crew/).first().waitFor({ timeout: 8000 }); await go(me, "/groups/g1"); });
  await step(me, "tapcap before 8 PM", async () => {
    await go(me, "/tapcap");
    await me.getByText(/opens at 8 PM/i).first().waitFor({ timeout: 6000 });
    await me.getByRole("timer").waitFor({ timeout: 2000 });
  });
  await step(me, "leaderboard", async () => { await go(me, "/leaderboard"); });
  await step(me, "find a friend: search, send, undo, own name, typo", async () => {
    await go(me, "/friends");
    const box = me.getByLabel(/find people by username/i).last();
    await box.fill("@fay"); await box.press("Enter");
    await me.getByText(/Fay Ito/).first().waitFor({ timeout: 8000 });
    await shots(me, "search-result");
    await me.getByRole("button", { name: /add friend/i }).first().click();
    await me.getByRole("button", { name: /requested/i }).first().waitFor({ timeout: 4000 }); // answers at once, before the page reloads
    await me.waitForTimeout(800);
    const fay = (await dbState()).friendships.find((f) => f.requester === ME.id && f.addressee.endsWith("6"));
    expect(fay && fay.status === "pending", "the friend request did not save");
    await box.fill("https://taplive.app/invite/fay"); await box.press("Enter");
    await me.getByRole("button", { name: /requested/i }).first().waitFor({ timeout: 8000 }); // a pasted link finds her, already requested
    await me.getByRole("button", { name: /requested/i }).first().click(); // undo
    await me.getByRole("button", { name: /add friend/i }).first().waitFor({ timeout: 4000 });
    await me.waitForTimeout(800);
    expect(!(await dbState()).friendships.some((f) => f.requester === ME.id && f.addressee.endsWith("6")), "undoing a request did not remove it");
    await box.fill("ada"); await box.press("Enter");
    await me.getByText(/That.s you/).first().waitFor({ timeout: 8000 });
    await box.fill("zzqq"); await box.press("Enter");
    await me.getByText(/No one goes by/).first().waitFor({ timeout: 8000 });
  });
  await step(me, "unfriend asks first", async () => {
    await go(me, "/u/bob");
    await me.getByRole("button", { name: /friends with bob/i }).click();
    await me.getByText(/Remove Bob Stone\?/).waitFor({ timeout: 3000 });
    await me.getByRole("button", { name: /^keep$/i }).click();
    await me.waitForTimeout(500);
    expect((await dbState()).friendships.find((f) => f.id === "f1").status === "accepted", "one tap removed a friend");
  });
  await step(me, "invite link as a member", async () => {
    await go(me, "/invite/nova");
    await me.getByText(/invited you to Tap. You.re already in/).first().waitFor({ timeout: 8000 });
    await shots(me, "invited-profile");
    await go(me, "/invite/ada");
    await me.getByText(/your own invite link/).first().waitFor({ timeout: 8000 });
    await go(me, "/invite/nobody_here");
    await me.getByText(/No one goes by/).first().waitFor({ timeout: 8000 });
    await shots(me, "no-such-person");
  });
  await step(me, "notifications", async () => { await go(me, "/notifications"); await me.getByText(/Eve|friend request|reacted|🔥/i).first().waitFor({ timeout: 8000 }); });
  await step(me, "friend profile", async () => { await go(me, "/u/bob"); await me.getByText(/Bob Stone/).first().waitFor(); await go(me, "/u/bob/stats"); });
  await step(me, "friend TapCap archive shows no TapCap numbers", async () => {
    await go(me, "/u/bob/tapcaps");
    await me.getByRole("heading", { name: /Bob Stone.s TapCaps/ }).waitFor({ timeout: 8000 });
    const days = me.getByRole("button", { name: /\d/ });
    if (await days.count()) await days.last().click().catch(() => {});
    await me.waitForTimeout(500);
    const bodyText = await me.locator("main#main").innerText(); expect(!/TapCap No\./.test(bodyText), "a friend's archive shows TapCap numbers, which give away days they cannot see: " + (bodyText.match(/.{40}TapCap No\..{20}/s)?.[0] ?? ""));
  });
  await step(me, "invite", async () => { await go(me, "/invite"); await shots(me, "invite-hub"); });
  await step(me, "welcome tour", async () => { await go(me, "/welcome"); });
  await step(me, "link an app", async () => {
    await go(me, "/account");
    await me.getByLabel("Search apps").first().fill("chess.com");
    const field = me.locator("#acct-chesscom");
    await field.waitFor({ timeout: 6000 });
    await field.fill("ada_l2");
    await me.getByRole("button", { name: /get a code|link account|get a new code/i }).first().click();
    await me.getByRole("alert").or(me.getByRole("status")).or(me.getByText(/code|linked|couldn.t find|try again/i)).first().waitFor({ timeout: 8000 });
  });
  await step(me, "installed-app feel", async () => {
    if (label !== "phone") return;
    // Pretend to be the home-screen app, then check offline notice, bottom padding and pull to refresh.
    await me.addInitScript(() => { const mm = window.matchMedia.bind(window); window.matchMedia = (q) => (/display-mode: standalone/.test(q) ? { matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false } : mm(q)); });
    await go(me, "/");
    await me.waitForLoadState("networkidle").catch(() => {}); await me.waitForTimeout(1500); // let the page's own start-up refresh settle first
    await me.context().setOffline(true);
    await me.getByRole("status").filter({ hasText: /you.re offline/i }).waitFor({ timeout: 3000 });
    await me.context().setOffline(false);
    await me.evaluate(() => window.dispatchEvent(new Event("online")));
    await me.getByRole("status").filter({ hasText: /you.re offline/i }).waitFor({ state: "detached", timeout: 8000 });
    await me.waitForTimeout(500); me.__errors.splice(0); // failed requests while the signal was genuinely gone are expected
    await go(me, "/");
    await me.waitForLoadState("networkidle").catch(() => {}); await me.waitForTimeout(1500); // wait for the page to finish starting up
    const pad = await me.evaluate(() => getComputedStyle(document.querySelector("main")).paddingBottom);
    expect(parseFloat(pad) >= 96, `bottom padding too small for the tab bar (${pad})`);
    // Synthetic touches: x stays put, y drags down from 420 to 600 (a clear pull from the very top of the page).
    const fire = (type, y) => me.evaluate(([type, y]) => { const t = new Touch({ identifier: 1, target: document.body, clientX: 195, clientY: y }); document.body.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === "touchend" ? [] : [t], changedTouches: [t] })); }, [type, y]);
    await me.evaluate(() => window.scrollTo(0, 0));
    await fire("touchstart", 420); for (const y of [460, 520, 600]) await fire("touchmove", y);
    await me.getByText(/release to refresh|pull to refresh/i).waitFor({ timeout: 3000 });
    await fire("touchend", 600);
    await me.getByText(/refreshing/i).or(me.getByText(/release to refresh/i)).waitFor({ state: "detached", timeout: 6000 });
  });
  await step(me, "settings", async () => { await go(me, "/account"); await go(me, "/account/blocked"); });
  await step(me, "privacy switches confirm what they saved", async () => {
    await go(me, "/account");
    const mineBefore = async () => (await dbState()).connections.filter((c) => c.user_id === "00000000-0000-0000-0000-000000000001" || /1$/.test(c.user_id));
    const radio = me.getByRole("radio", { name: "Only me" }).first();
    await radio.waitFor({ timeout: 8000 });
    await radio.click();
    await me.getByRole("status").filter({ hasText: /Saved\. Friends can no longer see this app/ }).first().waitFor({ timeout: 6000 });
    expect((await mineBefore()).some((c) => c.audience === "only-me"), "Only me said it saved but nothing changed in the database");
    // Refused write: it must say so plainly and the switch must go back, never pretend.
    await fetch(`${MOCK}/__fail?write=connections`);
    await me.getByRole("radio", { name: "Friends" }).first().click();
    await me.getByRole("status").filter({ hasText: /Didn.t save, so nothing changed/ }).first().waitFor({ timeout: 6000 });
    await me.waitForTimeout(600);
    expect(await me.getByRole("radio", { name: "Only me" }).first().getAttribute("aria-checked") === "true", "a refused audience change did not slide back to Only me");
    await fetch(`${MOCK}/__fail?clear=1`);
    // Pause: same two promises.
    const sw = me.getByRole("switch", { name: "Share taps from this app" }).first();
    await sw.click();
    await me.getByRole("status").filter({ hasText: /Saved\. This app is paused/ }).first().waitFor({ timeout: 6000 });
    await fetch(`${MOCK}/__fail?write=connections`);
    await me.getByRole("switch", { name: "Share taps from this app" }).first().click();
    await me.getByRole("status").filter({ hasText: /Didn.t save, so nothing changed/ }).first().waitFor({ timeout: 6000 });
    await fetch(`${MOCK}/__fail?clear=1`);
    // Master pause.
    await me.getByRole("switch", { name: "Share taps from all apps" }).click();
    await me.getByRole("status").filter({ hasText: /Saved\. Everything is paused/ }).first().waitFor({ timeout: 6000 });
    expect((await dbState()).profiles.find((x) => /1$/.test(x.id)).sharing_paused === true, "the master pause said it saved but did not");
  });
  await step(me, "sign out", async () => {
    await go(me, "/account");
    await me.getByRole("button", { name: /sign out/i }).first().click();
    await me.waitForURL((u) => u.pathname === "/" || /login/.test(u.pathname), { timeout: 8000 });
  });
  await me.context().close();

  // ---- a brand-new account: nothing linked, no friends (where prompts pile up) ----
  await reset(AFTERNOON);
  const fresh = await mkCtx(true, APP, AFTERNOON, NEWBIE);
  const prompts = [];
  await step(fresh, "new user feed", async () => {
    await go(fresh, "/");
    await fresh.getByRole("heading").first().waitFor({ timeout: 8000 });
    await fresh.screenshot({ path: `/tmp/tap-check-${label}-new-user.png`, fullPage: true });
    // Several different "do this next" boxes at once is clutter: count the primary calls to action.
    const ctas = await fresh.locator("main a, main button").evaluateAll((els) => els.filter((e) => /link an app|invite|add (a )?friend|get started|find friends|create a circle|turn on|enable/i.test(e.textContent ?? "") && e.getBoundingClientRect().height > 30).map((e) => (e.textContent ?? "").trim().slice(0, 40)));
    prompts.push(...ctas);
    expect(ctas.length <= 6, `a new user sees ${ctas.length} competing calls to action: ${ctas.join(" | ")}`);
  });
  for (const [n, path] of [["new user tapcap", "/tapcap"], ["new user friends", "/friends"], ["new user leaderboard", "/leaderboard"], ["new user notifications", "/notifications"], ["new user account", "/account"], ["new user circles", "/groups"], ["new user invite", "/invite"]]) {
    await step(fresh, n, async () => { await go(fresh, path); await fresh.getByRole("heading").first().waitFor({ timeout: 8000 }); });
  }
  await fresh.context().close();

  // ---- most real people: one linked app, a few items, no friends yet ----
  await reset(AFTERNOON);
  const NOW = Date.now();
  await fetch(`${MOCK}/__seed`, { method: "POST", body: JSON.stringify({
    connections: [{ id: "one1", user_id: NEWBIE.id, source: "chesscom", external_username: "nova_c", audience: "friends", paused: false, verified_at: new Date(NOW - 3600_000).toISOString(), created_at: new Date(NOW - 7200_000).toISOString(), last_synced_at: new Date(NOW - 60_000).toISOString(), fail_count: 0 }],
    items: [{ id: "00000000-0000-4000-8000-0000000000c1", user_id: NEWBIE.id, source: "chesscom", external_id: "n1", kind: "game", title: "Won vs tester", detail: "Blitz · 3 min", payload: { outcome: "win", result: "checkmated", timeClass: "blitz", rating: 1000, delta: 8, opponent: "tester", opponentRating: 990, color: "white" }, occurred_at: new Date(NOW - 1800_000).toISOString(), hidden: false, created_at: new Date(NOW - 1800_000).toISOString() }],
  }) });
  const one = await mkCtx(true, APP, AFTERNOON, NEWBIE);
  await step(one, "one app, no friends: home", async () => {
    await go(one, "/");
    await one.getByText(/Won vs tester/).first().waitFor({ timeout: 8000 });
    await one.screenshot({ path: `/tmp/tap-check-${label}-one-app-home.png`, fullPage: true });
    const ctas = await one.locator("main a, main button").evaluateAll((els) => els.filter((e) => /link an app|invite|add (a )?friend|get started|find friends|create a circle|turn on|enable/i.test(e.textContent ?? "") && e.getBoundingClientRect().height > 30).map((e) => (e.textContent ?? "").trim().slice(0, 40)));
    console.log("   one-app Home prompts:", ctas.join(" | "));
    expect(ctas.length <= 5, `one-app Home shows ${ctas.length} competing prompts: ${ctas.join(" | ")}`);
  });
  for (const [n, path] of [["one app: tapcap", "/tapcap"], ["one app: profile", "/u/nova"], ["one app: stats", "/u/nova/stats"], ["one app: first month", "/first-month"], ["one app: leaderboard", "/leaderboard"]]) {
    await step(one, n, async () => { await go(one, path); await one.getByRole("heading").first().waitFor({ timeout: 8000 }); });
  }
  await one.context().close();

  // ---- the live database as it is today: pending SQL not run yet ----
  await reset(AFTERNOON, true);
  const old = await mkCtx(true);
  await step(old, "old database: feed", async () => { await go(old, "/"); await old.getByText(/Midnight City|Won vs rival99|Hades II/).first().waitFor({ timeout: 8000 }); });
  await step(old, "old database: tapcap", async () => { await go(old, "/tapcap"); await old.getByRole("heading").first().waitFor(); });
  await step(old, "old database: leaderboard", async () => { await go(old, "/leaderboard"); await old.getByRole("heading").first().waitFor(); });
  await step(old, "old database: account", async () => { await go(old, "/account"); await old.getByLabel("Search apps").first().waitFor(); });
  await step(old, "old database: friend profile", async () => { await go(old, "/u/bob"); await old.getByText(/Bob Stone/).first().waitFor(); await go(old, "/u/bob/tapcaps"); });
  await step(old, "old database: notifications", async () => { await go(old, "/notifications"); await old.getByRole("heading").first().waitFor(); });
  await old.context().close();

  // ---- things fail: the page must say so quietly and never claim something false ----
  await reset(AFTERNOON);
  await fetch(`${MOCK}/__fail?table=friendships`);
  const sad = await mkCtx(true, APP, AFTERNOON, ME, "sad");
  await step(sad, "friends lookup fails: home", async () => {
    await go(sad, "/");
    await sad.getByText(/Couldn.t load your friends/).first().waitFor({ timeout: 8000 });
    await sad.getByText(/Midnight City|Won vs rival99|Hades II/).first().waitFor({ timeout: 8000 }); // the rest of the page stays
    for (const lie of [/Get started/, /It.s quiet in here/, /EXAMPLE/, /Invite a friend/, /Your feed is just you/]) expect(!(await sad.getByText(lie).count()), `a failed friends lookup still shows "${lie.source}"`);
    await sad.getByRole("button", { name: "Try again" }).first().click();
  });
  await step(sad, "friends lookup fails: friends page", async () => {
    await go(sad, "/friends");
    await sad.getByText(/Couldn.t load your friends/).first().waitFor({ timeout: 8000 });
    expect(!(await sad.getByText(/No friends yet/).count()), "a failed friends lookup says 'No friends yet'");
  });
  await reset(AFTERNOON);
  await fetch(`${MOCK}/__fail?rpc=unverified_sources`);
  await step(sad, "linked-apps lookup fails: home and profile", async () => {
    await go(sad, "/");
    await sad.getByText(/Midnight City|Won vs rival99|Hades II/).first().waitFor({ timeout: 8000 });
    expect(!(await sad.getByText(/Get started/).count()), "Get started shows although the lookup failed");
    await go(sad, "/u/bob");
    await sad.getByText(/Bob Stone/).first().waitFor();
    await sad.getByText(/Couldn.t load streaks/).first().waitFor({ timeout: 6000 });
  });
  await sad.context().close();

  // ---- signed in, 8:30 PM: TapCap is open ----
  await reset(EVENING);
  const late = await mkCtx(true, LATE, EVENING);
  await step(late, "tapcap after 8 PM", async () => {
    await go(late, "/tapcap");
    await late.getByText(/Teardrop|Massive Attack|songs?|tracks?|plays?|games?/i).first().waitFor({ timeout: 8000 });
    expect(!(await late.getByText(/opens at 8 ?PM|unlocks in/i).count()), "TapCap still shows as locked after 8 PM");
    await late.getByRole("img", { name: /^Taps by hour/ }).waitFor({ timeout: 8000 }); // the shape of the day
    await shots(late, "tapcap-shape");
  });
  await step(late, "feed after 8 PM", async () => { await go(late, "/"); await late.getByText(/Midnight City|Won vs rival99|Hades II/).first().waitFor({ timeout: 8000 }); });
  await late.context().close();
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => { console.error(e); process.exit(1); });
}
void ME;
