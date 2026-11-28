import { NextResponse, type NextRequest } from "next/server";
import { fetchGameIcon } from "@/lib/providers/roblox/api";

/** Redirects to a Roblox game's icon, looked up from its place id. Cached a day so Roblox is barely hit. */
export async function GET(req: NextRequest) {
  const place = Number(req.nextUrl.searchParams.get("place"));
  if (!Number.isInteger(place) || place <= 0) return new NextResponse(null, { status: 400 });
  const icon = await fetchGameIcon(undefined, place);
  if (!icon) return new NextResponse(null, { status: 404, headers: { "Cache-Control": "public, max-age=300" } });
  return NextResponse.redirect(icon, { status: 302, headers: { "Cache-Control": "public, max-age=86400, s-maxage=86400" } });
}
