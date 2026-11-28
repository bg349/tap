/** Services that prove ownership with a one-time code placed in a public profile field. */
export type CodeSource = "chesscom" | "lastfm" | "letterboxd" | "xbox" | "lichess" | "duolingo" | "reddit";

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
    field: "Bio, Location or Real name (any one works)",
    editUrl: "https://www.xbox.com/en-US/play/user/",
    steps: [
      "On an Xbox console: Profile & system, your gamertag, My profile, Customize profile, then paste the code into Bio.",
      "Or on a computer: account.xbox.com/en-us/Profile, Customize, then Bio or Location.",
      "Save, make sure your profile is public, wait a minute, then press “Check now”.",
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
  duolingo: {
    name: "Duolingo",
    accountLabel: "Your Duolingo username",
    placeholder: "e.g. luis",
    field: "Bio",
    editUrl: "https://www.duolingo.com/settings/account",
    steps: [
      "Open duolingo.com in a browser and sign in, then go to Settings → Profile.",
      "Paste the code into the Bio box (you can put it after your text). Click Save changes.",
      "Make sure your profile is public, then come back here and press “Check now”.",
    ],
  },
};

export const isCodeSource = (s: string): s is CodeSource => s in CODE_SERVICES;

export type LinkStatus = "none" | "unverified" | "pending" | "expired" | "verified";

export interface LinkView {
  account: string | null;
  status: LinkStatus;
  code: string | null;
  expiresAt: string | null;
  audience: "only-me" | "friends";
  paused: boolean;
}
