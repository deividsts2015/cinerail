import type { Kind } from "@/data/catalog";

const MOVIE_HOST = "https://myembed.biz";
const SERIES_HOST = "https://myembed.shop";
const DUB_HOST = "https://superflixapi.today";
const HOSTS = new Set(["myembed.biz", "myembed.shop", "archive.org", "superflixapi.today"]);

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

export function dubUrl(
  title: { kind: Kind; id: string; tmdb?: string; imdb?: string },
  season = 1,
  episode = 1,
) {
  const id = String(title.tmdb || title.imdb || title.id || "").trim();
  if (!/^(tt\d+|\d+)$/i.test(id)) return null;
  const safe = encodeURIComponent(id);
  if (title.kind === "series") {
    const s = Math.max(1, Math.floor(season) || 1);
    const e = Math.max(1, Math.floor(episode) || 1);
    return `${DUB_HOST}/serie/${safe}/${s}/${e}#noLink`;
  }
  return `${DUB_HOST}/filme/${safe}#noLink`;
}

export function sessionUrl(
  title: { kind: Kind; id: string; embed?: string; tmdb?: string; imdb?: string },
  season = 1,
  episode = 1,
  audio: "original" | "dub" = "original",
) {
  if (audio === "dub") {
    const dubbed = dubUrl(title, season, episode);
    if (dubbed) return dubbed;
  }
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
