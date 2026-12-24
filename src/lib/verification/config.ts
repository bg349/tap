/** Services that prove ownership with a one-time code placed in a public profile field. */
export type CodeSource = "chesscom" | "lastfm" | "letterboxd" | "xbox" | "lichess" | "duolingo" | "reddit" | "twitch" | "github" | "roblox" | "anilist" | "bluesky" | "hackernews" | "codeforces" | "youtube" | "listenbrainz" | "mastodon";

export interface CodeService {
  name: string;
  accountLabel: string;
  placeholder: string;
  /** Where the code goes, shown to the user. */
  field: string;
  /** Click-by-click steps. */
  steps: string[];
  editUrl: string;
  /** Extra line for the phone app, only where the vendor's own help confirms where the box lives there. */
  app?: string;
}

export const CODE_SERVICES: Record<CodeSource, CodeService> = {
  chesscom: {
    name: "Chess.com",
    accountLabel: "Your chess.com username",
    placeholder: "e.g. hikaru",
    field: "Location",
    editUrl: "https://www.chess.com/settings/profile",
    app: "In the Chess.com app: More → Profile → the three dots (top right) → Edit Profile, paste into Location, then tap the check mark.",
    steps: [
      "Open Chess.com settings, sign in, and choose Profile. Scroll down to the Details section.",
      "Paste the code into the Location box (after your city is fine). Press Save.",
    ],
  },
  lastfm: {
    name: "Last.fm",
    accountLabel: "Your Last.fm username",
    placeholder: "e.g. rj",
    field: "Name",
    editUrl: "https://www.last.fm/settings",
    steps: [
      "Open last.fm/settings and sign in.",
      "Paste the code into the Name box (you can put it after your name). Click Save changes.",
    ],
  },
  letterboxd: {
    name: "Letterboxd",
    accountLabel: "Your Letterboxd username",
    placeholder: "e.g. dave",
    field: "review",
    editUrl: "https://letterboxd.com/film/the-godfather/",
    steps: [
      "Open any film page on Letterboxd and sign in. Press “Review or Log…”.",
      "Write the code in the review box, then Save and Publish it as public (Tap can't see a private review). You can edit or remove the review once it says Verified.",
    ],
  },
  xbox: {
    name: "Xbox",
    accountLabel: "Your Xbox gamertag",
    placeholder: "e.g. Major Nelson",
    field: "message (or Bio)",
    editUrl: "https://www.xbox.com/en-US/play/user/",
    steps: [
      "Open the Xbox app (or your console) and send a message containing exactly your code to the gamertag {TAP}. In the phone app: tap the chat bubble, then New message, search {TAP}, paste the code and send.",
      "If you can't find it, first add {TAP} as a friend (Friends, Add friend, search {TAP}).",
      "Wait a minute, then come back here and press “Check now”. (If you can edit Bio, Location or Real name, pasting the code there also works.)",
    ],
  },
  lichess: {
    name: "Lichess",
    accountLabel: "Your Lichess username",
    placeholder: "e.g. DrNykterstein",
    field: "Biography",
    editUrl: "https://lichess.org/account/profile",
    steps: [
      "Open lichess.org/account/profile and sign in.",
      "Paste the code into the Biography box (you can put it after your text). Click Save.",
    ],
  },
  reddit: {
    name: "Reddit",
    accountLabel: "Your Reddit username",
    placeholder: "e.g. spez",
    field: "About description",
    editUrl: "https://www.reddit.com/settings/profile",
    steps: [
      "Open reddit.com/settings/profile and sign in.",
      "Paste the code into the “About description” box. Click Save.",
    ],
  },
  twitch: {
    name: "Twitch",
    accountLabel: "Your Twitch username",
    placeholder: "e.g. shroud",
    field: "About (bio)",
    editUrl: "https://dashboard.twitch.tv/settings/channel",
    steps: [
      "Open dashboard.twitch.tv/settings/channel and sign in (or Twitch → profile picture → Creator Dashboard → Settings → Channel).",
      "Paste the code into the “About” / bio box under your profile. Click Save Changes.",
    ],
  },
  github: {
    name: "GitHub",
    accountLabel: "Your GitHub username",
    placeholder: "e.g. torvalds",
    field: "Bio",
    editUrl: "https://github.com/settings/profile",
    steps: [
      "Open github.com/settings/profile and sign in.",
      "Paste the code into the Bio box (you can put it after your text). Click Update profile.",
    ],
  },
  roblox: {
    name: "Roblox",
    accountLabel: "Your Roblox username",
    placeholder: "e.g. Builderman",
    field: "About Me",
    editUrl: "https://www.roblox.com/my/account#!/info",
    app: "In the Roblox app: More (three dots) → Account Info → Personal (labels may differ slightly).",
    steps: [
      "Open Roblox settings (the gear, top right → Settings) on the website and sign in, then choose Account Info.",
      "Under Personal, paste the code into the “About Me” box. Press Save at the bottom of the page.",
    ],
  },
  anilist: {
    name: "AniList",
    accountLabel: "Your AniList username",
    placeholder: "e.g. Josh",
    field: "About",
    editUrl: "https://anilist.co/settings",
    steps: [
      "Open anilist.co/settings and sign in.",
      "Paste the code into the About box (you can put it after your text). Click Save changes.",
    ],
  },
  bluesky: {
    name: "Bluesky",
    accountLabel: "Your Bluesky handle",
    placeholder: "e.g. alice.bsky.social",
    field: "Description",
    editUrl: "https://bsky.app/settings",
    steps: [
      "Open bsky.app and sign in. In the side menu choose Profile, then Edit Profile.",
      "Paste the code into the Description box (after your text is fine). Press Save Changes.",
    ],
  },
  hackernews: {
    name: "Hacker News",
    accountLabel: "Your Hacker News username",
    placeholder: "e.g. pg",
    field: "About",
    editUrl: "https://news.ycombinator.com/user",
    steps: [
      "Open news.ycombinator.com and sign in, then click your username at the top.",
      "Paste the code into the “about” box (you can put it after your text). Click update.",
    ],
  },
  codeforces: {
    name: "Codeforces",
    accountLabel: "Your Codeforces handle",
    placeholder: "e.g. tourist",
    field: "Organization",
    editUrl: "https://codeforces.com/settings/social",
    steps: [
      "Open codeforces.com/settings/social and sign in.",
      "Paste the code into the “Organization” box (you can put it after your text). Click Save changes.",
    ],
  },
  youtube: {
    name: "YouTube",
    accountLabel: "Your YouTube channel (@handle)",
    placeholder: "e.g. @mkbhd",
    field: "Description (at the very start)",
    editUrl: "https://studio.youtube.com",
    steps: [
      "Open YouTube Studio and sign in. In the left menu choose Customization, then Profile.",
      "Paste the code at the very start of the Description box, before your other text. Press Publish.",
    ],
  },
  listenbrainz: {
    name: "ListenBrainz",
    accountLabel: "Your ListenBrainz username",
    placeholder: "e.g. rob",
    field: "MusicBrainz biography",
    editUrl: "https://musicbrainz.org/account/edit",
    steps: [
      "Open musicbrainz.org/account/edit and sign in (it is the same account as ListenBrainz).",
      "Paste the code into the Biography box (you can put it after your text). Click Save.",
    ],
  },
  mastodon: {
    name: "Mastodon",
    accountLabel: "Your Mastodon address",
    placeholder: "e.g. alice@mastodon.social",
    field: "Bio",
    editUrl: "https://joinmastodon.org/servers",
    steps: [
      "Open your Mastodon server on the web, sign in, and go to Preferences → Public profile → Edit profile.",
      "Paste the code into the Bio box (you can put it after your text). Click Save changes.",
    ],
  },
  duolingo: {
    name: "Duolingo",
    accountLabel: "Your Duolingo username",
    placeholder: "e.g. luis",
    field: "Name",
    editUrl: "https://www.duolingo.com/settings/account",
    app: "In the Duolingo app: Profile tab → the gear → Profile → the name box. If you can't find it, use duolingo.com in your phone's browser.",
    steps: [
      "Open duolingo.com in a browser and sign in, then open More → Settings.",
      "Paste the code into the Name box (you can put it after your name). Click Save changes.",
      "Make sure your profile is public (Settings → Privacy).",
    ],
  },
};

/** Apps that can also be proven by signing in with the app itself (no code to paste). Needs no key or approval. */
export type OneTapSource = "lichess" | "mastodon";
export const isOneTap = (s: string): s is OneTapSource => s === "lichess" || s === "mastodon";

export const isCodeSource = (s: string): s is CodeSource => s in CODE_SERVICES;

/** "claimed" = linked by typing the username: working and shown to friends marked Unverified, until the owner proves it. */
export type LinkStatus = "none" | "unverified" | "pending" | "expired" | "verified" | "claimed";

/** Result of linking or verifying an app: the message, plus what friends will see now and a personal invite link. */
export type LinkState = {
  error?: string;
  notice?: string;
  /** Set by the quiet automatic check: the code isn't there yet, nothing is wrong. */
  waiting?: boolean;
  /** With `waiting`: the other service is busy or limiting us, so Tap pauses and keeps trying. Never an error. */
  busy?: boolean;
  /** How long Tap will wait before trying again, in milliseconds. */
  retryMs?: number;
  values?: Record<string, string>;
  linked?: boolean;
  preview?: { id: string; title: string; detail: string | null; occurredAt: string }[];
  inviteUrl?: string | null;
} | undefined;

export interface LinkView {
  account: string | null;
  status: LinkStatus;
  code: string | null;
  expiresAt: string | null;
  audience: "only-me" | "friends";
  paused: boolean;
  /** True after several failed background refreshes in a row (provider down, username changed, or profile private). */
  failing?: boolean;
}
