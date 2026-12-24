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
    version: "1.70.0",
    date: "2026-12-24",
    title: "Your first month on Tap",
    notes: ["A picture of your first month: your best streak, your busiest day and a square for every day. Save it or post it as a story. Find it under Account, My first month.", "It only uses what you share with friends. Anything you hide, pause or keep to Only me stays off it."],
  },
  ...WORDLE,
  ...HEVY,
  ...NEW_APPS,
  {
    version: "1.53.4",
    date: "2026-11-30",
    title: "Xbox linking fixed",
    notes: ["Linking an Xbox gamertag now finds real accounts correctly. If Xbox is briefly unavailable you will see that, instead of being told the gamertag does not exist."],
  },
  {
    version: "1.53.3",
    date: "2026-11-30",
    title: "Xbox link fix",
    notes: ["The Xbox card now always shows Tap's Xbox account, TapAppXbox, as a tap-through link to its profile, before and after you link."],
  },
  {
    version: "1.53.2",
    date: "2026-11-30",
    title: "Easier Xbox linking",
    notes: ["When you link Xbox, the Tap gamertag in the steps is now a tap-through link to its Xbox profile, so you can message the code in one move."],
  },
  {
    version: "1.53.1",
    date: "2026-11-30",
    title: "Music counts fixed",
    notes: [
      "Fixed songs being counted twice in a Last.fm listening post, so track counts and Top artist now match what you really played.",
      "Covers that are missing or fail to load are now hidden instead of showing a placeholder.",
    ],
  },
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
  {
    version: "1.49.0",
    date: "2026-11-29",
    title: "TapCaps get a new look every day",
    notes: [
      "Every day's TapCap now has its own layout, not just new colours: a poster, a ticket, a newspaper front page and more.",
      "TapCaps follow the seasons. All of December is winter and holiday themed, with other months getting their own look.",
      "Today's TapCap opens at 8 PM in your time zone. Before then you'll see a countdown. Past days are always open.",
    ],
  },
  {
    version: "1.48.0",
    date: "2026-11-29",
    title: "Join in, simplified",
    notes: ["\"Join in\" no longer pings your friend. It now opens what they are doing, like the Roblox game, the track or the stream, so you can actually join. Nothing is sent and nobody is nudged."],
  },
  {
    version: "1.47.0",
    date: "2026-11-29",
    title: "Easier on the eyes",
    notes: ["Clearer text colours and button contrast, especially in dark mode, plus screen-reader labels on more fields. The look stays the same."],
  },
  {
    version: "1.46.0",
    date: "2026-11-29",
    title: "A friendlier first day",
    notes: [
      "New accounts now get a clear next step on the feed, profile, TapCap and leaderboard.",
      "Account has a calmer \"Your data and privacy\" section that shows who can see each app, with pause, download and delete in one place.",
      "Invite links now show a nice preview card when you share them.",
    ],
  },
  {
    version: "1.45.0",
    date: "2026-11-29",
    title: "Quiet hours",
    notes: ["New on Account, under notifications: pick quiet hours and Tap holds your pushes overnight. Nothing is lost, it all waits in your notifications."],
  },
  {
    version: "1.44.0",
    date: "2026-11-29",
    title: "Your call on leaderboards",
    notes: [
      "New switch on Account: hide yourself from friends' leaderboards. Friends are never told.",
      "The welcome tour now has a Back to the tour link when you go link your apps, and circle invites get the tour too.",
    ],
  },
  {
    version: "1.43.0",
    date: "2026-11-29",
    title: "Late-night taps count",
    notes: ["Anything you do between the 8 PM TapCap drop and midnight now joins that same day's TapCap. Reopen it before bed to see the final count."],
  },
  {
    version: "1.42.0",
    date: "2026-11-29",
    title: "Share your profile",
    notes: ["Your public profile is now your card: tap Share profile on it to copy or send the link. The old View my card button is gone."],
  },
  {
    version: "1.41.0",
    date: "2026-11-29",
    title: "A proper welcome",
    notes: ["New accounts now get a short, skippable welcome tour: link your first app, bring friends, turn on notifications, and see your privacy controls. Skip any step, or the whole thing."],
  },
  {
    version: "1.40.0",
    date: "2026-11-29",
    title: "Daily leaderboards",
    notes: [
      "The leaderboard now opens on Today, with a fresh board every day at midnight Eastern, for you and your friends and inside each circle. Week, Month and All time are still a tap away.",
      "Only what people share with you counts, paused apps stay out, and Calm mode still hides the leaderboard on your device.",
    ],
  },
  {
    version: "1.39.0",
    date: "2026-11-29",
    title: "Your profile is your public page",
    notes: ["Tapping Profile now opens your page exactly as friends see it. Use the Edit profile button there to change your name, photo or bio."],
  },
  {
    version: "1.38.0",
    date: "2026-11-29",
    title: "TapCap starts fresh",
    notes: ["TapCap numbering restarted for everyone. Saturday, Nov 28 is No. 1, and milestones now count from there. Earlier days stay in your archive, just without a number."],
  },
  {
    version: "1.37.0",
    date: "2026-11-29",
    title: "TapCap opens as a picture",
    notes: ["On a computer, Save PNG now opens your TapCap in a new tab so you can look at it first, then right-click to save or copy it. Phones still use the share sheet."],
  },
  {
    version: "1.36.0",
    date: "2026-11-29",
    title: "TapCap has its own page",
    notes: [
      "Your TapCap now opens as a full page: the whole daily card, with Save or share PNG and a replay as a story.",
      "Tapping a day on your TapCap calendar opens that day's card with Save or share. Past TapCaps sit right on the page. Notifications and the TapCap button on your profile all go there.",
    ],
  },
  {
    version: "1.35.0",
    date: "2026-11-29",
    title: "Calm mode",
    notes: [
      "New Calm mode on your account page hides streak flames, streak slides and the leaderboard on your device.",
      "Sharing on Tap stays optional: nobody sees who viewed your stories, and pausing or muting never notifies anyone.",
    ],
  },
  {
    version: "1.34.0",
    date: "2026-11-29",
    title: "Save your TapCap as a picture",
    notes: [
      "Open your own TapCap and tap Save PNG for a story-sized card to post or send to group chats.",
      "On a phone it opens the share sheet; on a computer it downloads.",
      "The card looks different every day, and it only ever shows your own taps.",
    ],
  },
  {
    version: "1.33.0",
    date: "2026-11-29",
    title: "TapCap numbers and milestones",
    notes: [
      "Every TapCap now has your own number: TapCap No. 12 is your 12th day on Tap.",
      "Hit a milestone (1, 7, 10, 30, 50, 100, 200, 365 and beyond) and your TapCap gets a special badge.",
    ],
  },
  {
    version: "1.32.0",
    date: "2026-11-29",
    title: "Friendlier names and bios",
    notes: [
      "Bios now follow the same friendly-language rules as comments and captions.",
      "Emoji are welcome in your display name, as long as there are at least 3 letters alongside them.",
    ],
  },
  {
    version: "1.31.0",
    date: "2026-11-29",
    title: "Captions",
    notes: [
      "Add a short caption (up to 140 characters, emoji welcome) to any of your own taps with + Add caption.",
      "Tap Edit to change it or Remove to delete it. There are one-tap starters if you're stuck.",
      "Friends see it under your card and in Live now. Only people who can already see the tap can see its caption.",
    ],
  },
  {
    version: "1.30.0",
    date: "2026-11-29",
    title: "Invite people to a circle by link",
    notes: [
      "Open a circle, tap Edit, and create an invite link or QR code. Pick when it expires, and turn it off any time.",
      "Whoever opens it signs up or logs in, then asks to join. They send you a friend request and join the circle once you accept.",
      "People who join by link know the circle exists and who invited them. Circles you build yourself stay private.",
    ],
  },
  {
    version: "1.30.0",
    date: "2026-11-29",
    title: "See what you have in common",
    notes: [
      "Friend profiles now show a music taste match, plus the games, artists, songs and films you both enjoyed lately.",
      "Chess ratings sit side by side, so you can see who's ahead.",
      "Feed cards get a little 🤝 note when you do the same thing as a friend.",
      "Only apps your friend already shares with you are compared.",
    ],
  },
  {
    version: "1.29.0",
    date: "2026-11-29",
    title: "Circles",
    notes: [
      "Make circles like Roommates or Chess club from your friends, under Circles.",
      "Each circle has its own feed, Live now and leaderboard. Switch between All and your circles at the top of Home.",
      "Circles are private to you: friends aren't told and see nothing new. Everyone's own sharing settings still apply.",
    ],
  },
  {
    version: "1.28.0",
    date: "2026-11-29",
    title: "Choose how far back friends can look",
    notes: [
      "New TapCap history setting in Account: Today only, 7 days, 30 days, 90 days or All time.",
      "Friends can only replay TapCaps inside the window you pick. You always see your whole archive.",
    ],
  },
  {
    version: "1.27.0",
    date: "2026-11-29",
    title: "See what friends have linked",
    notes: [
      "A friend's profile now shows the apps they've linked, with their usernames. Tap one to open it.",
      "Only apps they share with you appear. Paused apps stay hidden.",
    ],
  },
  {
    version: "1.26.0",
    date: "2026-11-29",
    title: "Everything is a tap",
    notes: [
      "Updates and moments are now simply called taps, everywhere: your feed, stats, TapCap, notifications, settings and the day reel.",
      "\"12 taps today\", \"Delete this tap\", \"Recent taps\". Same Tap, one clear word.",
      "Tapcap is now spelled TapCap.",
    ],
  },
  {
    version: "1.25.0",
    date: "2026-11-29",
    title: "A fresher, richer feed",
    notes: [
      "Listening cards now lead with the track playing right now: big cover art, a glowing backdrop pulled from the art, and a live equalizer.",
      "See your artists, your most-played artist and roughly how long you listened at a glance, with a smooth strip of covers to scroll.",
      "\"Show all\" opens a clean track list with cover art.",
      "Every card in the feed now shares one look: art-tinted backgrounds, bold titles, and live equalizers for chess, films, games, Roblox, Twitch and more.",
    ],
  },
  {
    version: "1.24.0",
    date: "2026-11-29",
    title: "Roblox game icons",
    notes: [
      "Roblox sessions now show the game's own icon instead of a generic block, in your feed, Live now and the friends panel.",
    ],
  },
  {
    version: "1.23.0",
    date: "2026-11-29",
    title: "TapCap archive",
    notes: [
      "Missed a TapCap? Every past day now lives in a calendar. Open it from \"Past TapCaps\" next to your recap on your profile.",
      "Tap any highlighted day to replay that day's TapCap, and share it with your invite link.",
      "Friends can browse each other's archive too, and it follows the same privacy as everything else: paused apps, private sessions and deleted activity stay hidden.",
    ],
  },
  {
    version: "1.22.0",
    date: "2026-11-29",
    title: "TapCap drops at 8 PM",
    notes: [
      "TapCap now drops for everyone at the same time: 8 PM in your own time zone, every day you were active.",
      "You get \"Your TapCap is ready\" as a notification, and the feed shows a live countdown to the next drop.",
      "Open your TapCap from the top of the feed and tap Share to send the card, with your invite link, to friends. You can turn the notification off under Notifications in your account.",
    ],
  },
  {
    version: "1.21.0",
    date: "2026-11-28",
    title: "Join in on live activity",
    notes: [
      "See a friend playing chess, listening to music or gaming? Tap \"Join in\" on their Live now card or in the Now active panel and they get a ping.",
      "They can answer with \"Tap back\" from their notifications. Pushes can be switched on or off under Join-ins in your account.",
      "Joining respects blocks, mutes and private sessions, and there's a short cooldown so nobody gets spammed.",
    ],
  },
  {
    version: "1.20.0",
    date: "2026-11-28",
    title: "Easier friend invites",
    notes: [
      "New \"Invite friends\" link in the sidebar: copy your personal link, share it from your phone, or show the QR code.",
      "Invite links now show a proper preview with your name when sent in chats.",
      "Shared TapCap cards now carry your invite link, so anyone who sees one can join and add you.",
    ],
  },
  {
    version: "1.19.0",
    date: "2026-11-28",
    title: "Say hello to TapCap",
    notes: ["The daily recap now has a name: TapCap (tap + recap). Tap a friend's circle at the top of the feed to watch their TapCap, and share yours from your profile."],
  },
  {
    version: "1.18.3",
    date: "2026-11-28",
    title: "Emoji picker fixed",
    notes: ["The emoji picker no longer gets cut off inside post cards or runs off the edge of your phone screen, doesn't pop the keyboard over the emoji, and accepts any emoji you type or paste."],
  },
  {
    version: "1.18.2",
    date: "2026-11-28",
    title: "Story counts match",
    notes: ["The song count on your story's first card now matches the Music page. Live \"now playing\" blips no longer count as extra songs."],
  },
  {
    version: "1.18.1",
    date: "2026-11-28",
    title: "Right song on stories",
    notes: [
      "The background song on a story is now your actual most-played song of the day (ties go to the latest), not just the first alphabetically.",
      "Song previews must now match the exact title and artist. No more covers, remixes or karaoke versions: if there's no exact match, the story stays quiet.",
    ],
  },
  {
    version: "1.18.0",
    date: "2026-11-28",
    title: "Roblox play time",
    notes: [
      "Roblox now shows how long you've been playing, like Discord: \"Playing Adopt Me for 23 min\", counting up live in Live now, the friends panel and the feed.",
      "When you leave the game it turns into \"Played for 1h 12m\", and that real time feeds your daily story.",
    ],
  },
  {
    version: "1.17.3",
    date: "2026-11-28",
    title: "Roblox live status",
    notes: [
      "\"Playing now\" on Roblox stays in Live now for as long as you're in a game, and no longer disappears if the badge lookup hiccups.",
    ],
  },
  {
    version: "1.17.2",
    date: "2026-11-28",
    title: "Pinned panel no longer covers the page",
    notes: ["When you pin the Now active panel open, the rest of the site now shrinks to sit beside it instead of sliding underneath."],
  },
  {
    version: "1.17.1",
    date: "2026-11-28",
    title: "Roblox activity fix",
    notes: [
      "Roblox now checks every minute for the game you're in, so each game you play is recorded.",
      "Roblox syncing was timing out and never showing anything. It's now much lighter and looks back 30 days for earned badges and games.",
    ],
  },
  {
    version: "1.17.0",
    date: "2026-11-28",
    title: "Real app logos",
    notes: [
      "Chess.com, Last.fm, Letterboxd, Reddit, GitHub and the other apps now show their real logos instead of emoji and symbols, in the feed, stories, streaks, leaderboards and your Link accounts page.",
    ],
  },
  {
    version: "1.16.1",
    date: "2026-11-28",
    title: "Tidier live panel",
    notes: ["Removed the play button from the live activity panel on the right. Song previews still play in the feed and stories."],
  },
  {
    version: "1.16.0",
    date: "2026-11-28",
    title: "Richer day reels",
    notes: [
      "The first card of a day reel now breaks your updates down by app, so you can see how many were chess, music and more.",
      "A day reel plays the person's most played song of the day quietly in the background. Tap the speaker to mute it.",
    ],
  },
  {
    version: "1.15.0",
    date: "2026-11-28",
    title: "Roblox games",
    notes: [
      "Roblox now shows the games you played, with an icon and roughly how long you played.",
      "Roblox games appear in your day reel and the friends activity panel.",
    ],
  },
  {
    version: "1.14.0",
    date: "2026-11-28",
    title: "Richer day reels",
    notes: [
      "React with an emoji or send a quick reply right from a friend's story.",
      "Song slides now play 30-second previews.",
      "New GitHub and Roblox slides, plus a trophy slide on streak milestones.",
      "A slim progress bar along the top shows how long each slide has left.",
    ],
  },
  {
    version: "1.13.0",
    date: "2026-11-28",
    title: "Play songs right in Tap",
    notes: [
      "Tap the play button on any song to hear a 30-second preview without leaving the site.",
      "A small player stays at the bottom while you browse, with pause and a seek bar.",
      "Full songs need a streaming account and licensing, so there is an Open link when you want the whole track.",
    ],
  },
  {
    version: "1.12.0",
    date: "2026-11-28",
    title: "React with any emoji",
    notes: [
      "Tap the + next to a post's reactions to pick any emoji, with search and your recent ones.",
      "Reactions now group by emoji with counts, and notifications show the emoji you chose.",
    ],
  },
  {
    version: "1.11.0",
    date: "2026-11-28",
    title: "A tidier Link accounts page",
    notes: [
      "Search your apps by name and filter by category: Music, Gaming, Chess & board, Film & TV and more.",
      "Apps now sit in a grid, three across on desktop, instead of one long list.",
      "Newly linked apps now share with friends by default. You can still switch any app to Only me.",
    ],
  },
  {
    version: "1.10.0",
    date: "2026-11-28",
    title: "Block and mute",
    notes: [
      "Mute someone from their profile to hide their activity from you. They're never told.",
      "Block someone to end any friendship and disappear from each other: no profile, search, feed or notifications.",
      "Manage both lists any time under Account → Blocked & muted.",
    ],
  },
  {
    version: "1.9.0",
    date: "2026-11-28",
    title: "GitHub and Roblox",
    notes: [
      "New links: GitHub (commits, pull requests, stars) and Roblox (badges you earn).",
      "Both get their own streaks, stats and spots in your day reel.",
    ],
  },
  {
    version: "1.8.0",
    date: "2026-11-28",
    title: "Remove posts, go private",
    notes: [
      "Tap the bin on any of your own posts to remove it for good. It won't come back on the next sync.",
      "New private sessions: pause all sharing for 30 minutes, an hour, a few hours or until tomorrow. A countdown shows, and it ends by itself.",
      "Anything that happens during a private session stays hidden afterwards.",
    ],
  },
  {
    version: "1.7.0",
    date: "2026-11-28",
    title: "A streak for every app",
    notes: [
      "Each connected app now has its own streak, in its own colour: Last.fm, chess.com, Lichess, Letterboxd, Reddit, Duolingo and more.",
      "Your overall Tap streak is still there on top.",
    ],
  },
  {
    version: "1.6.0",
    date: "2026-11-28",
    title: "A richer look",
    notes: [
      "A whole new look: a bolder display font, deeper plum tones and glowing orange gradients.",
      "Every post now carries its app's colour and badge, and avatars get their own colourful tile.",
      "Friendlier empty pages with a little ripple illustration, plus titles with icons on Friends, Leaderboard and Notifications.",
      "The bottom bar on phones now floats.",
    ],
  },
  {
    version: "1.5.2",
    date: "2026-11-28",
    title: "Day reel, bolder",
    notes: [
      "Bolder look: a new display font, glowing per-app gradients and numbers that count up.",
      "Recaps are now a day reel: a vertical timeline with a colourful card for each app.",
      "Swipe up for the next moment, sideways for the next person. Music pulses, chess shows a board, streaks burn.",
      "Circles with something new glow orange and show how many moments await.",
      "Letterboxd verification reviews no longer show up as posts.",
    ],
  },
  {
    version: "1.5.0",
    date: "2026-11-28",
    title: "Daily recap stories",
    notes: [
      "Tap a friend's circle on Home to watch their day: songs, games, films and streaks.",
      "A bright ring means something new; tap to advance, hold to pause, swipe down to close.",
      "Your own circle shows your recap too. Paused apps stay hidden, as always.",
    ],
  },
  {
    version: "1.4.0",
    date: "2026-11-28",
    title: "Push notifications, recaps & a fresh look",
    notes: [
      "Push notifications: get pinged when friends go live or react (turn on in Account).",
      "Weekly Recap and Stats: see how your week looked at a glance.",
      "Streaks and friends leaderboards for every app, by week, month or all-time.",
      "New links: Lichess, Reddit and Duolingo, plus Twitch live status.",
      "Pause or disconnect any app whenever you like, and Report anything that looks off.",
      "Cleaner design across the whole app, with smoother motion.",
    ],
  },
];

export const LATEST = RELEASES[0];
export const VERSION_KEY = "tap_seen_version";
export const OPEN_EVENT = "tap:whats-new";
