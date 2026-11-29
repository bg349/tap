// One place for the public site address. Set NEXT_PUBLIC_SITE_URL in Vercel
// (e.g. https://taplive.app) to move the whole app; falls back to the old address.
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://tap-rouge-five.vercel.app").replace(/\/+$/, "");
export const SITE_HOST = SITE_URL.replace(/^https?:\/\//, "");
