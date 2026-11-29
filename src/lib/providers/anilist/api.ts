import "server-only";

/** AniList's public GraphQL API: no key needed. ANILIST_API_BASE can point at a mock for testing. */
const URL_ = process.env.ANILIST_API_BASE ?? "https://graphql.anilist.co";

export interface AnilistActivity {
  id: number;
  status: string;
  progress: string | null;
  createdAt: number; // unix seconds
  title: string;
  type: "ANIME" | "MANGA";
}

export interface AnilistProfile {
  id: number;
  username: string;
  about: string;
  avatar: string | null;
  url: string;
  createdAt: number | null;
  animeCount: number;
  episodes: number;
  daysWatched: number;
  mangaCount: number;
  chapters: number;
}

async function gql<T>(query: string, variables: Record<string, unknown>): Promise<T | null> {
  const res = await fetch(URL_, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query, variables }),
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (res.status === 404) return null;
  const body = (await res.json().catch(() => null)) as { data?: T; errors?: { status?: number }[] } | null;
  if (body?.errors?.some((e) => e.status === 404)) return null;
  if (!res.ok || !body?.data) throw new Error(`AniList returned ${res.status}`);
  return body.data;
}

/** Public profile, or null if there's no such user. Throws if AniList can't be reached. */
export async function fetchAnilistProfile(name: string): Promise<AnilistProfile | null> {
  const d = await gql<{
    User: {
      id: number; name: string; about: string | null; siteUrl: string; createdAt: number | null;
      avatar: { large: string | null } | null;
      statistics: { anime: { count: number; episodesWatched: number; minutesWatched: number }; manga: { count: number; chaptersRead: number } };
    } | null;
  }>(
    `query($name:String){User(name:$name){id name about(asHtml:false) siteUrl createdAt avatar{large}
      statistics{anime{count episodesWatched minutesWatched} manga{count chaptersRead}}}}`,
    { name },
  );
  const u = d?.User;
  if (!u) return null;
  return {
    id: u.id,
    username: u.name,
    about: u.about ?? "",
    avatar: u.avatar?.large ?? null,
    url: u.siteUrl,
    createdAt: u.createdAt ?? null,
    animeCount: u.statistics?.anime?.count ?? 0,
    episodes: u.statistics?.anime?.episodesWatched ?? 0,
    daysWatched: Math.round(((u.statistics?.anime?.minutesWatched ?? 0) / 1440) * 10) / 10,
    mangaCount: u.statistics?.manga?.count ?? 0,
    chapters: u.statistics?.manga?.chaptersRead ?? 0,
  };
}

/** Latest anime and manga list updates for a user id. */
export async function fetchAnilistActivity(userId: number): Promise<AnilistActivity[]> {
  const d = await gql<{
    Page: { activities: ({ id?: number; status?: string; progress?: string | null; createdAt?: number; media?: { type?: string; title?: { english?: string | null; romaji?: string | null } } } | null)[] };
  }>(
    `query($id:Int){Page(perPage:12){activities(userId:$id,type:MEDIA_LIST,sort:ID_DESC){
      ... on ListActivity{id status progress createdAt media{type title{english romaji}}}}}}`,
    { id: userId },
  );
  const out: AnilistActivity[] = [];
  for (const a of d?.Page?.activities ?? []) {
    const title = a?.media?.title?.english || a?.media?.title?.romaji;
    if (!a?.id || !a.status || !a.createdAt || !title) continue;
    out.push({ id: a.id, status: a.status, progress: a.progress ?? null, createdAt: a.createdAt, title, type: a.media?.type === "MANGA" ? "MANGA" : "ANIME" });
  }
  return out;
}
