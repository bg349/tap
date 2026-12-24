/** Where tapping a notification (in-app or from a lock-screen push) should land. */
export function notificationTarget(n: {
  type: string;
  handle?: string | null;
  itemExists: boolean;
  itemId?: string | null;
}): string {
  switch (n.type) {
    case "reaction":
    case "comment":
      // A deleted or hidden post falls back to the list, which explains it, rather than a dead page.
      return n.itemId && n.itemExists ? `/p/${n.itemId}` : "/notifications";
    case "friend_accepted":
      return n.handle ? `/u/${encodeURIComponent(n.handle)}` : "/notifications";
    case "tapcap":
      return "/tapcap";
    default:
      // Friend requests need their Accept/Decline buttons; join-ins are answered from the list.
      return "/notifications";
  }
}
