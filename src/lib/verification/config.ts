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
}

export const CODE_SERVICES: Record<CodeSource, CodeService> = {
  chesscom: {
    name: "Chess.com",
    accountLabel: "Your chess.com username",
    placeholder: "e.g. hikaru",
    field: "Location",
    editUrl: "https://www.chess.com/settings",
    steps: [
      "Open chess.com/settings and sign in.",
      "Find the Location box.",
      "Paste the code into Location (you can put it after your city). Click Save.",
      "Come back here and press “Check now”.",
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
      "Come back here and press “Check now”.",
    ],
  },
  letterboxd: {
    name: "Letterboxd",
    accountLabel: "Your Letterboxd username",
    placeholder: "e.g. dave",
    field: "review",
    editUrl: "https://letterboxd.com/film/the-godfather/",
    steps: [
      "Open any film page on Letterboxd and sign in.",
      "Click “Review or log” and write a review with the code in it, then Save. (You can delete the review once verified.)",
      "Come back here and press “Check now”.",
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
      "Come back here and press “Check now”.",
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
      "Come back here and press “Check now”.",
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
      "Come back here and press “Check now”.",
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
      "Come back here and press “Check now”. You can remove the code afterwards.",
    ],
  },
  roblox: {
    name: "Roblox",
    accountLabel: "Your Roblox username",
    placeholder: "e.g. Builderman",
    field: "About (description)",
    editUrl: "https://www.roblox.com/my/account#!/info",
    steps: [
      "Open roblox.com/my/account and sign in.",
      "Under Personal, paste the code into the “About” / description box. Click Save.",
      "Come back here and press “Check now”. You can remove the code afterwards.",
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
      "Come back here and press “Check now”. You can remove the code afterwards.",
    ],
  },
  bluesky: {
    name: "Bluesky",
    accountLabel: "Your Bluesky handle",
    placeholder: "e.g. alice.bsky.social",
    field: "Bio (description)",
    editUrl: "https://bsky.app/settings",
    steps: [
      "Open bsky.app and sign in, then open your profile and tap “Edit profile”.",
      "Paste the code into your Bio (you can put it after your text). Click Save.",
      "Come back here and press “Check now”. You can remove the code afterwards.",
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
      "Come back here and press “Check now”. You can remove the code afterwards.",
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
      "Come back here and press “Check now”. You can remove the code afterwards.",
    ],
  },
  youtube: {
    name: "YouTube",
    accountLabel: "Your YouTube channel (@handle)",
    placeholder: "e.g. @mkbhd",
    field: "Description (at the very start)",
    editUrl: "https://studio.youtube.com",
    steps: [
      "Open studio.youtube.com and sign in. Click Customization, then Basic info.",
      "Paste the code at the very start of the Description box, before your other text. Click Publish.",
      "Come back here and press “Check now”. It can take a few minutes to show up. You can remove the code afterwards.",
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
      "Come back here and press “Check now”. You can remove the code afterwards.",
    ],
  },
  mastodon: {
    name: "Mastodon",
    accountLabel: "Your Mastodon address",
    placeholder: "e.g. alice@mastodon.social",
    field: "Bio",
    editUrl: "https://joinmastodon.org/servers",
    steps: [
      "Open your Mastodon server, sign in, and go to Preferences → Profile.",
      "Paste the code into the Bio box (you can put it after your text). Click Save changes.",
      "Come back here and press “Check now”. You can remove the code afterwards.",
    ],
  },
  duolingo: {
    name: "Duolingo",
    accountLabel: "Your Duolingo username",
    placeholder: "e.g. luis",
    field: "Name",
    editUrl: "https://www.duolingo.com/settings/account",
    steps: [
      "Open duolingo.com in a browser and sign in, then go to Settings → Profile.",
      "Paste the code into the Name box (you can put it after your name). Click Save changes.",
      "Make sure your profile is public, then come back here and press “Check now”. You can change your name back afterwards.",
    ],
  },
};

export const isCodeSource = (s: string): s is CodeSource => s in CODE_SERVICES;

/** "claimed" = linked by typing the username: working and shown to friends marked Unverified, until the owner proves it. */
export type LinkStatus = "none" | "unverified" | "pending" | "expired" | "verified" | "claimed";

/** Result of linking or verifying an app: the message, plus what friends will see now and a personal invite link. */
export type LinkState = {
  error?: string;
  notice?: string;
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
