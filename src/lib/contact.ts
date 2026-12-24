/**
 * The public contact address, set in ONE place: the Vercel setting NEXT_PUBLIC_CONTACT_EMAIL
 * (for example hello@taplive.app). Until it is set, pages say how to get help inside Tap
 * and never show a placeholder. Never put a personal address here.
 */
const raw = (process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? "").trim();
export const CONTACT_EMAIL: string | null = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(raw) ? raw : null;
