import type { CatalogPage, Title } from "@/data/catalog";
import { embedUrl } from "@/lib/embed";

const TREND_CAP = 40;
const CLASSIC_ROWS = 40;
const CLASSIC_QUERY = [
  "mediatype:movies",
  "collection:(feature_films OR silent_films)",
  "licenseurl:(*publicdomain*)",
  "NOT subject:(sex OR erotic OR erotica OR nudity OR porn OR xxx)",
  "NOT title:(sex OR erotic OR nude OR porn OR xxx)",
].join(" AND ");

const cache = new Map<string, { at: number; value: CatalogPage }>();
const TTL = 10 * 60 * 1000;
const EMPTY: CatalogPage = { items: [], page: 1, totalPages: 1, total: 0 };

type Meta = {
  id?: string;
  imdb_id?: string;
  name?: string;
  type?: string;
  year?: string;
  releaseInfo?: string;
  imdbRating?: string;
  description?: string;
  genre?: string[] | string;
  moviedb_id?: number | string;
  popularity?: number;
};

function remember(key: string, value: CatalogPage) {
  cache.set(key, { at: Date.now(), value });
  if (cache.size > 80) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  return value;
}

function cached(key: string) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.value;
  return null;
}

function clean(value: unknown) {
  return String(value ?? "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function yearOf(value: unknown) {
  const match = clean(value).match(/\d{4}/);
  return match ? Number(match[0]) : 0;
}

function trendTitle(meta: Meta): Title | null {
  const id = clean(meta.imdb_id || meta.id);
  if (!/^tt\d+$/i.test(id) || meta.type === "series") return null;
  const genres = Array.isArray(meta.genre) ? meta.genre : meta.genre ? [meta.genre] : [];
  return {
    id,
    tmdb: clean(meta.moviedb_id),
    imdb: id,
    kind: "movie",
    title: clean(meta.name) || "Filme",
    original: clean(meta.name) || "Filme",
    year: yearOf(meta.year || meta.releaseInfo),
    rating: Number(meta.imdbRating) || 0,
    genres: genres.map((genre) => clean(genre)).filter(Boolean).slice(0, 3),
    blurb: clean(meta.description).slice(0, 280),
    poster: `https://images.metahub.space/poster/medium/${id}/img`,
    backdrop: `https://images.metahub.space/background/medium/${id}/img`,
    embed: embedUrl("movie", id),
    badge: "Em alta",
    seasonCount: 0,
    popularity: Number(meta.popularity) || 0,
    voteCount: 0,
  };
}

function classicTitle(doc: Record<string, unknown>): Title | null {
  const id = clean(doc.identifier);
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{1,79}$/.test(id) || id.includes("..")) return null;
  const title = clean(doc.title) || id;
  return {
    id,
    tmdb: "",
    imdb: "",
    kind: "movie",
    title,
    original: title,
    year: yearOf(doc.year),
    rating: 0,
    genres: [],
    blurb: clean(doc.description).slice(0, 280),
    poster: `https://archive.org/services/img/${encodeURIComponent(id)}`,
    embed: `https://archive.org/embed/${encodeURIComponent(id)}`,
    badge: "Domínio público",
    seasonCount: 0,
    popularity: Number(doc.downloads) || 0,
    voteCount: 0,
  };
}

async function readJson(url: string) {
  const response = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "CineRail/1.0" },
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error("Fonte indisponível");
  return response.json();
}

export async function fetchTrend(page: number): Promise<CatalogPage> {
  const key = `trend|${page}`;
  const hit = cached(key);
  if (hit) return hit;
  const skip = Math.max(0, page - 1) * 50;
  const url = skip
    ? `https://v3-cinemeta.strem.io/catalog/movie/top/skip=${skip}.json`
    : "https://v3-cinemeta.strem.io/catalog/movie/top.json";
  const data = (await readJson(url)) as { metas?: Meta[] };
  const items = (data.metas ?? []).map(trendTitle).filter((item): item is Title => item !== null);
  if (!items.length) return remember(key, { items: [], page: Math.max(1, page - 1), totalPages: Math.max(1, page - 1), total: Math.max(0, page - 1) * 50 });
  const more = items.length >= 40 && page < TREND_CAP;
  return remember(key, {
    items,
    page,
    totalPages: more ? TREND_CAP : page,
    total: more ? TREND_CAP * 50 : (page - 1) * 50 + items.length,
  });
}

export async function fetchClassic(page: number): Promise<CatalogPage> {
  const key = `classic|${page}`;
  const hit = cached(key);
  if (hit) return hit;
  const params = new URLSearchParams({
    q: CLASSIC_QUERY,
    rows: String(CLASSIC_ROWS),
    page: String(page),
    output: "json",
  });
  params.append("sort[]", "downloads desc");
  for (const field of ["identifier", "title", "year", "description", "downloads"]) {
    params.append("fl[]", field);
  }
  const data = (await readJson(`https://archive.org/advancedsearch.php?${params}`)) as {
    response?: { numFound?: number; docs?: Record<string, unknown>[] };
  };
  const found = Number(data.response?.numFound) || 0;
  const items = (data.response?.docs ?? []).map(classicTitle).filter((item): item is Title => item !== null);
  return remember(key, {
    items,
    page,
    totalPages: Math.max(1, Math.ceil(found / CLASSIC_ROWS)),
    total: found,
  });
}

export async function fetchExtraPage(shelf: "trend" | "classic", page: number): Promise<CatalogPage> {
  try {
    return shelf === "trend" ? await fetchTrend(page) : await fetchClassic(page);
  } catch {
    return EMPTY;
  }
}

export async function findTrendTitle(id: string): Promise<Title | null> {
  try {
    const data = (await readJson(`https://v3-cinemeta.strem.io/meta/movie/${encodeURIComponent(id)}.json`)) as {
      meta?: Meta;
    };
    return data.meta ? trendTitle(data.meta) : null;
  } catch {
    return null;
  }
}

export async function findClassicTitle(id: string): Promise<Title | null> {
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{1,79}$/.test(id) || id.includes("..")) return null;
  try {
    const data = (await readJson(`https://archive.org/metadata/${encodeURIComponent(id)}`)) as {
      metadata?: Record<string, unknown>;
    };
    const meta = data.metadata;
    if (!meta || clean(meta.mediatype) !== "movies") return null;
    return classicTitle(meta);
  } catch {
    return null;
  }
}

function lucene(value: string) {
  return value.replace(/[+\-!(){}[\]^"~*?:\\/&|]/g, " ").replace(/\s+/g, " ").trim();
}

export async function searchExtras(query: string): Promise<Title[]> {
  const q = query.trim().slice(0, 80);
  if (q.length < 2) return [];
  const [trend, classic] = await Promise.all([
    readJson(`https://v3-cinemeta.strem.io/catalog/movie/top/search=${encodeURIComponent(q)}.json`)
      .then((data: { metas?: Meta[] }) => (data.metas ?? []).map(trendTitle).filter((item): item is Title => item !== null))
      .catch(() => [] as Title[]),
    readJson(
      `https://archive.org/advancedsearch.php?${new URLSearchParams({
        q: `${CLASSIC_QUERY} AND title:(${lucene(q) || q})`,
        rows: "20",
        page: "1",
        output: "json",
      })}&fl[]=identifier&fl[]=title&fl[]=year&fl[]=description`,
    )
      .then((data: { response?: { docs?: Record<string, unknown>[] } }) =>
        (data.response?.docs ?? []).map(classicTitle).filter((item): item is Title => item !== null),
      )
      .catch(() => [] as Title[]),
  ]);
  const seen = new Set<string>();
  return [...trend, ...classic].filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}
