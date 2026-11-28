import "server-only";

/**
 * GitHub public REST API. No key needed (60 requests/hour per server IP); set GITHUB_TOKEN in the
 * environment (any token with no scopes) to raise that to 5,000. GITHUB_API_BASE can point at a mock.
 */
const API = process.env.GITHUB_API_BASE ?? "https://api.github.com";

export interface GithubProfile {
  login: string;
  name: string;
  bio: string;
  avatar?: string;
  url: string;
  repos: number;
  followers: number;
  createdAt: number | null; // unix seconds
}

export interface GithubActivity {
  id: string;
  kind: "push" | "pr" | "issue" | "star" | "create" | "fork" | "release" | "comment" | "review";
  repo: string;
  title: string;
  detail?: string;
  url: string;
  at: number; // ms
  count?: number;
}

async function gh(path: string): Promise<Response> {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "Tap/0.1 (profile aggregator; https://github.com/bg349/tap)",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  return fetch(`${API}${path}`, { headers, cache: "no-store", signal: AbortSignal.timeout(8000) });
}

/** Public profile, or null if there is no such user. Throws if GitHub can't be reached. */
export async function fetchGithubProfile(username: string): Promise<GithubProfile | null> {
  const res = await gh(`/users/${encodeURIComponent(username)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GitHub returned ${res.status}`);
  const d = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!d || typeof d.login !== "string") throw new Error("GitHub gave an unexpected answer");
  if (d.type === "Organization") return null;
  const created = Date.parse(String(d.created_at ?? ""));
  return {
    login: d.login,
    name: String(d.name ?? ""),
    bio: String(d.bio ?? ""),
    avatar: typeof d.avatar_url === "string" ? d.avatar_url : undefined,
    url: String(d.html_url ?? `https://github.com/${d.login}`),
    repos: Number(d.public_repos ?? 0),
    followers: Number(d.followers ?? 0),
    createdAt: Number.isNaN(created) ? null : Math.floor(created / 1000),
  };
}

const short = (s: unknown, n = 80) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);

/** Recent public events, newest first. Throws if GitHub can't be reached. */
export async function fetchGithubActivity(username: string): Promise<GithubActivity[]> {
  const res = await gh(`/users/${encodeURIComponent(username)}/events/public?per_page=40`);
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`GitHub returned ${res.status}`);
  const events = (await res.json().catch(() => [])) as Record<string, any>[]; // eslint-disable-line @typescript-eslint/no-explicit-any
  const out: GithubActivity[] = [];
  for (const e of Array.isArray(events) ? events : []) {
    const repo = String(e.repo?.name ?? "");
    const p = e.payload ?? {};
    const base = { id: `gh-${e.id}`, repo, at: Date.parse(String(e.created_at ?? "")) };
    if (!repo || Number.isNaN(base.at)) continue;
    const repoUrl = `https://github.com/${repo}`;
    switch (e.type) {
      case "PushEvent": {
        const commits = Array.isArray(p.commits) ? p.commits : [];
        const n = Number(p.size ?? commits.length) || commits.length || 1;
        out.push({ ...base, kind: "push", title: `Pushed ${n} commit${n === 1 ? "" : "s"} to ${repo}`, detail: short(commits.at(-1)?.message, 90) || undefined, url: repoUrl, count: n });
        break;
      }
      case "PullRequestEvent": {
        const pr = p.pull_request ?? {};
        const verb = p.action === "closed" && pr.merged ? "Merged" : p.action === "closed" ? "Closed" : p.action === "opened" ? "Opened" : null;
        if (verb) out.push({ ...base, kind: "pr", title: `${verb} a pull request in ${repo}`, detail: short(pr.title, 90), url: String(pr.html_url ?? repoUrl) });
        break;
      }
      case "PullRequestReviewEvent":
        out.push({ ...base, kind: "review", title: `Reviewed a pull request in ${repo}`, detail: short(p.pull_request?.title, 90), url: String(p.review?.html_url ?? repoUrl) });
        break;
      case "IssuesEvent":
        if (p.action === "opened" || p.action === "closed")
          out.push({ ...base, kind: "issue", title: `${p.action === "opened" ? "Opened" : "Closed"} an issue in ${repo}`, detail: short(p.issue?.title, 90), url: String(p.issue?.html_url ?? repoUrl) });
        break;
      case "IssueCommentEvent":
      case "CommitCommentEvent":
        out.push({ ...base, kind: "comment", title: `Commented in ${repo}`, detail: short(p.comment?.body, 90) || undefined, url: String(p.comment?.html_url ?? repoUrl) });
        break;
      case "WatchEvent":
        out.push({ ...base, kind: "star", title: `Starred ${repo}`, url: repoUrl });
        break;
      case "ForkEvent":
        out.push({ ...base, kind: "fork", title: `Forked ${repo}`, url: repoUrl });
        break;
      case "ReleaseEvent":
        out.push({ ...base, kind: "release", title: `Released ${short(p.release?.tag_name, 30) || "a version"} of ${repo}`, url: String(p.release?.html_url ?? repoUrl) });
        break;
      case "CreateEvent":
        if (p.ref_type === "repository") out.push({ ...base, kind: "create", title: `Created ${repo}`, detail: short(p.description, 90) || undefined, url: repoUrl });
        break;
    }
  }
  return out.sort((a, b) => b.at - a.at);
}
