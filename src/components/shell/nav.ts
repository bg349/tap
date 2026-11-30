export type NavItem = {
  id: string;
  label: string;
  href: string;
  /** Pages that don't exist yet render as "Soon" instead of a dead link. */
  ready: boolean;
  /** Hidden from the mobile tab bar (too crowded); sidebar only. */
  desktopOnly?: boolean;
};

export const navItems: NavItem[] = [
  { id: "home", label: "Home", href: "/", ready: true },
  { id: "friends", label: "Friends", href: "/friends", ready: true },
  { id: "groups", label: "Circles", href: "/groups", ready: true, desktopOnly: true },
  { id: "leaderboard", label: "Leaderboard", href: "/leaderboard", ready: true },
  { id: "tapcap", label: "TapCap", href: "/tapcap", ready: true, desktopOnly: true },
  { id: "link", label: "Link accounts", href: "/account", ready: true },
  { id: "notifications", label: "Notifications", href: "/notifications", ready: true },
  { id: "profile", label: "Profile", href: "/profile", ready: true },
];
