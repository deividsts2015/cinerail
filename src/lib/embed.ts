import type { Kind } from "@/data/catalog";

const MOVIE_HOST = "https://myembed.biz";
const SERIES_HOST = "https://myembed.shop";
const HOSTS = new Set(["myembed.biz", "myembed.shop", "archive.org"]);

export function embedUrl(kind: Kind, id: string, season = 1, episode = 1) {
  const safe = encodeURIComponent(id.trim());
  if (kind === "series") {
    const s = Math.max(1, Math.floor(season) || 1);
    const e = Math.max(1, Math.floor(episode) || 1);
    return `${SERIES_HOST}/serie/${safe}/${s}/${e}`;
  }
  return `${MOVIE_HOST}/filme/${safe}`;
}

export function safeEmbed(url: string | undefined | null) {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || !HOSTS.has(parsed.hostname)) return null;
    if (parsed.hostname === "archive.org" && !parsed.pathname.startsWith("/embed/")) return null;
    return parsed.toString().replace(/\/$/, "");
  } catch {
    return null;
  }
}

export function sessionUrl(
  title: { kind: Kind; id: string; embed?: string },
  season = 1,
  episode = 1,
) {
  if (title.kind === "movie") {
    return safeEmbed(title.embed) ?? embedUrl("movie", title.id);
  }
  const base = safeEmbed(title.embed)?.replace(/\/\d+\/\d+$/, "");
  const s = Math.max(1, Math.floor(season) || 1);
  const e = Math.max(1, Math.floor(episode) || 1);
  if (base) return `${base}/${s}/${e}`;
  return embedUrl("series", title.id, s, e);
}

export function isMediaId(value: string) {
  return /^(tt\d+|\d+)$/i.test(value.trim());
}
