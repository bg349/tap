import { NextResponse, type NextRequest } from "next/server";
import { createClient, getUser } from "@/lib/supabase/server";
import { postWordle } from "@/lib/wordle/post";

/** Android "Share to Tap" target: Wordle's Share sheet sends the result here and it is posted in one step. */
export async function GET(req: NextRequest) {
  const dest = (m: string, kind: "ok" | "err") => NextResponse.redirect(new URL(`/account?wordle=${kind}&m=${encodeURIComponent(m)}#wordle`, req.url));
  // This changes data on a GET, so refuse links followed from another website. The Android share sheet
  // and typing the address send "none" or "same-origin"; a link on someone else's page sends "cross-site".
  if (req.headers.get("sec-fetch-site") === "cross-site") return NextResponse.redirect(new URL("/account", req.url));
  const user = await getUser();
  if (!user) return NextResponse.redirect(new URL("/login", req.url));
  const text = [req.nextUrl.searchParams.get("text"), req.nextUrl.searchParams.get("title")].filter(Boolean).join("\n");
  const res = await postWordle(await createClient(), user.id, text);
  return dest(res.ok ? res.notice : res.error, res.ok ? "ok" : "err");
}
