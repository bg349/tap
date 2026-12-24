/**
 * Release notes. To ship a new "What's new" popup, add an entry to the TOP of this list
 * (newest first) with a new version — nothing else needs to change.
 * The popup shows once per person for each new top version.
 */
export type Release = { version: string; date: string; title: string; notes: string[] };

/** Only announced once the new apps can actually be linked (see EXTRA_LINKS_ENABLED in providers/shelved.ts). */
const NEW_APPS: Release[] = process.env.EXTRA_LINKS_ENABLED === "1" ? [
  {
    version: "1.50.0",
    date: "2026-11-29",
    title: "More apps to link",
    notes: [
      "YouTube: your new video uploads show up in your feed.",
      "Steam now works for everyone, with no setup: see what you are playing right now.",
      "Bluesky: your public posts show up in your feed, with your follower count on your profile.",
      "Hacker News: the stories you share and comments you leave, plus your karma.",
      "Codeforces: the problems you solve and your contest rating.",
      "ListenBrainz: the free, open Last.fm alternative, so your music shows live again.",
      "Mastodon: your public posts and follower count, from any server.",
      "Add them in Account, under Linked apps. As always, you choose who sees each one.",
    ],
  },
] : [];

const HEVY: Release[] = process.env.HEVY_ENABLED === "1" ? [
  {
    version: "1.60.0",
    date: "2026-12-01",
    title: "Workouts: link Hevy",
    notes: [
      "Hevy: your finished lifting workouts show in your feed, with time, sets and weight moved.",
      "Add it in Account, under Linked apps, with your Hevy API key (needs Hevy Pro). You choose who sees it.",
    ],
  },
] : [];

const WORDLE: Release[] = process.env.WORDLE_ENABLED === "1" ? [
  {
    version: "1.61.0",
    date: "2026-12-24",
    title: "Share your Wordle",
    notes: [
      "Wordle: share your daily result and friends see your guess grid and your streak.",
      "Add it in Account, under Linked apps. Press Share in Wordle, then Paste my Wordle in Tap.",
    ],
  },
] : [];

export const RELEASES: Release[] = [
  {
    version: "1.81.0",
    date: "2026-12-24",
    title: "The shape of your day",
    notes: [
      "TapCap now shows your day as a 24-hour dial: when you started, when you peaked, when you finished.",
      "Once there are a few weeks of history, each app is set against your usual day of the week.",
      "Your archive is a wall of little dials, one per TapCap.",
    ],
  },
  {
    version: "1.80.0",
    date: "2026-12-24",
    title: "A tidier Tap",
    notes: [
      "One calmer look across every page: same buttons, spacing and wording everywhere.",
      "Notifications open exactly what they are about, and Leaderboard ranks by days shown up so volume can't win.",
      "Linking an app is quicker: Tap checks your code by itself.",
    ],
  },
  {
    version: "1.70.0",
    date: "2026-12-24",
    title: "Your first month on Tap",
    notes: ["A picture of your first month: your best streak, your busiest day and a square for every day. Save it or post it as a story. Find it under Account, My first month.", "It only uses what you share with friends. Anything you hide, pause or keep to Only me stays off it."],
  },
  ...WORDLE,
  ...HEVY,
  ...NEW_APPS,
  {
    version: "1.53.0",
    date: "2026-11-30",
    title: "Xbox is here",
    notes: [
      "Link your Xbox gamertag to show what you are playing right now and your recent games.",
      "Add it in Account, under Linked apps. You will message a one-time code to Tap's Xbox account to prove it is you.",
    ],
  },
  {
    version: "1.52.0",
    date: "2026-11-30",
    title: "Better people suggestions",
    notes: [
      "People you may know now also looks at the apps you both use, so you find friends who share your taste.",
      "Each suggestion says why: mutual friends or apps in common. Only the app names are used, never anyone's account.",
    ],
  },
  {
    version: "1.51.0",
    date: "2026-11-30",
    title: "Smoother and tidier",
    notes: [
      "Pages now show a skeleton shaped like the page while they load, so nothing jumps around.",
      "If a page hits a problem, you stay in the app with a clear Try again button instead of a dead end.",
    ],
  },
];

export const LATEST = RELEASES[0];
export const VERSION_KEY = "tap_seen_version";
export const OPEN_EVENT = "tap:whats-new";
