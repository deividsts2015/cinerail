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

function trendTitle(meta: Meta, allowSeries = false): Title | null {
  const id = clean(meta.imdb_id || meta.id);
  const series = meta.type === "series";
  if (!/^tt\d+$/i.test(id) || (series && !allowSeries)) return null;
  const genres = Array.isArray(meta.genre) ? meta.genre : meta.genre ? [meta.genre] : [];
  return {
    id,
    tmdb: clean(meta.moviedb_id),
    imdb: id,
    kind: series ? "series" : "movie",
    title: clean(meta.name) || "Filme",
    original: clean(meta.name) || "Filme",
    year: yearOf(meta.year || meta.releaseInfo),
    rating: Number(meta.imdbRating) || 0,
    genres: genres.map((genre) => clean(genre)).filter(Boolean).slice(0, 3),
    blurb: clean(meta.description).slice(0, 280),
    poster: `https://images.metahub.space/poster/medium/${id}/img`,
    backdrop: `https://images.metahub.space/background/medium/${id}/img`,
    embed: embedUrl(series ? "series" : "movie", id),
    badge: series ? "Série" : "Em alta",
    seasonCount: series ? 1 : 0,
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
  const items = (data.metas ?? []).map((meta) => trendTitle(meta)).filter((item): item is Title => item !== null);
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

export async function fetchSeriesTrend(page = 1): Promise<CatalogPage> {
  const key = `series-trend|${page}`;
  const hit = cached(key);
  if (hit) return hit;
  const skip = Math.max(0, page - 1) * 50;
  const url = skip
    ? `https://v3-cinemeta.strem.io/catalog/series/top/skip=${skip}.json`
    : "https://v3-cinemeta.strem.io/catalog/series/top.json";
  const data = (await readJson(url)) as { metas?: Meta[] };
  const items = (data.metas ?? [])
    .map((meta) => trendTitle(meta, true))
    .filter((item): item is Title => item !== null && item.kind === "series");
  return remember(key, {
    items,
    page,
    totalPages: items.length >= 40 && page < 20 ? 20 : page,
    total: items.length,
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

const FILM_TYPES = new Set(["Q11424", "Q24869", "Q506240", "Q202866"]);
const SERIES_TYPES = new Set(["Q5398426", "Q581714", "Q1259759", "Q639528"]);

export function foldName(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function closeness(name: string, query: string) {
  if (!name || !query) return 9;
  if (name === query) return 0;
  if (name.startsWith(query) || query.startsWith(name)) return 1;
  if (name.includes(query) || query.includes(name)) return 2;
  const words = new Set(query.split(" ").filter((word) => word.length > 2));
  const hits = name.split(" ").filter((word) => words.has(word)).length;
  if (words.size && hits >= Math.min(2, words.size)) return 3;
  return 6;
}

export function rankTitles(items: Title[], query: string) {
  const wanted = foldName(query);
  const seen = new Set<string>();
  const ranked = items
    .filter((item) => {
      const key = item.id.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((item, index) => ({
      item,
      index,
      score: Math.min(closeness(foldName(item.title), wanted), closeness(foldName(item.original), wanted)),
    }));
  const strong = ranked.some((row) => row.score <= 2);
  return ranked
    .filter((row) => !strong || row.score <= 3)
    .sort((a, b) => a.score - b.score || (a.score <= 2 ? a.item.year - b.item.year : a.index - b.index))
    .map(({ item }) => item);
}

type WikiClaim = { mainsnak?: { datavalue?: { value?: unknown } } };
type WikiEntity = {
  labels?: Record<string, { value?: string }>;
  aliases?: Record<string, { value?: string }[]>;
  claims?: Record<string, WikiClaim[]>;
};

function claimValue(entity: WikiEntity, prop: string) {
  return entity.claims?.[prop]?.[0]?.mainsnak?.datavalue?.value;
}

async function wikiGet(url: string) {
  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": "CineRail/1.0 (github.com/deividsts2015/cinerail; catalog search)",
    },
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) return null;
  return response.json();
}

async function searchPortuguese(query: string): Promise<Title[]> {
  const key = `pt|${foldName(query)}`;
  const hit = cached(key);
  if (hit) return hit.items;
  const searchUrl = `https://www.wikidata.org/w/api.php?${new URLSearchParams({
    action: "wbsearchentities",
    search: query,
    language: "pt",
    uselang: "pt",
    type: "item",
    limit: "8",
    format: "json",
  })}`;
  const found = (await wikiGet(searchUrl)) as { search?: { id?: string; description?: string }[] } | null;
  const ids = (found?.search ?? []).map((item) => item.id).filter((id): id is string => Boolean(id));
  if (!ids.length) return remember(key, { ...EMPTY, items: [] }).items;
  const details = (await wikiGet(
    `https://www.wikidata.org/w/api.php?${new URLSearchParams({
      action: "wbgetentities",
      ids: ids.join("|"),
      props: "labels|aliases|claims",
      languages: "pt|en",
      format: "json",
    })}`,
  )) as { entities?: Record<string, WikiEntity> } | null;
  const notes = new Map((found?.search ?? []).map((item) => [item.id, clean(item.description)]));
  const wanted = foldName(query);
  const items = ids
    .map((id): Title | null => {
      const entity = details?.entities?.[id];
      if (!entity) return null;
      const imdb = clean(claimValue(entity, "P345"));
      if (!/^tt\d+$/i.test(imdb)) return null;
      const types = (entity.claims?.P31 ?? [])
        .map((claim) => (claim.mainsnak?.datavalue?.value as { id?: string } | undefined)?.id)
        .filter((type): type is string => Boolean(type));
      const series = types.some((type) => SERIES_TYPES.has(type));
      if (!series && !types.some((type) => FILM_TYPES.has(type))) return null;
      const label = clean(entity.labels?.pt?.value || entity.labels?.en?.value);
      const english = clean(entity.labels?.en?.value || label);
      const aliases = (entity.aliases?.pt ?? []).map((alias) => clean(alias.value)).filter(Boolean);
      const names = [label, ...aliases].filter(Boolean);
      const title =
        [...names].sort((a, b) => closeness(foldName(a), wanted) - closeness(foldName(b), wanted))[0] || label;
      const date = claimValue(entity, "P577") as { time?: string } | undefined;
      return {
        id: imdb,
        tmdb: "",
        imdb,
        kind: series ? "series" : "movie",
        title: title || english || "Filme",
        original: english && english !== title ? english : title,
        year: yearOf(date?.time),
        rating: 0,
        genres: [] as string[],
        blurb: notes.get(id) || "",
        poster: `https://images.metahub.space/poster/medium/${imdb}/img`,
        backdrop: `https://images.metahub.space/background/medium/${imdb}/img`,
        embed: embedUrl(series ? "series" : "movie", imdb),
        badge: series ? "Série" : "Filme",
        seasonCount: series ? 1 : 0,
        popularity: 0,
        voteCount: 0,
      };
    })
    .filter((item): item is Title => item !== null);
  return remember(key, { items, page: 1, totalPages: 1, total: items.length }).items;
}

async function searchCinemeta(kind: "movie" | "series", query: string) {
  try {
    const data = (await readJson(
      `https://v3-cinemeta.strem.io/catalog/${kind}/top/search=${encodeURIComponent(query)}.json`,
    )) as { metas?: Meta[] };
    return (data.metas ?? []).map((meta) => trendTitle(meta, true)).filter((item): item is Title => item !== null);
  } catch {
    return [] as Title[];
  }
}

export async function searchExtras(query: string): Promise<Title[]> {
  const q = query.trim().slice(0, 80);
  if (q.length < 2) return [];
  const [portuguese, movies, series, classic] = await Promise.all([
    searchPortuguese(q).catch(() => [] as Title[]),
    searchCinemeta("movie", q),
    searchCinemeta("series", q),
    readJson(
      `https://archive.org/advancedsearch.php?${new URLSearchParams({
        q: `${CLASSIC_QUERY} AND title:(${lucene(q) || q})`,
        rows: "12",
        page: "1",
        output: "json",
      })}&fl[]=identifier&fl[]=title&fl[]=year&fl[]=description`,
    )
      .then((data: { response?: { docs?: Record<string, unknown>[] } }) =>
        (data.response?.docs ?? []).map(classicTitle).filter((item): item is Title => item !== null),
      )
      .catch(() => [] as Title[]),
  ]);
  const related = [...movies, ...series, ...classic].filter((item) => {
    const wanted = foldName(q);
    return closeness(foldName(item.title), wanted) <= 3 || closeness(foldName(item.original), wanted) <= 3;
  });
  return rankTitles([...portuguese, ...(related.length || !portuguese.length ? related : [])], q);
}
