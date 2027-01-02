import {
  INITIAL_TITLE,
  type CatalogPage,
  type HomeCatalog,
  type Kind,
  type Shelf,
  type ShelfSlice,
  type Title,
  sameTitle,
} from "@/data/catalog";
import { embedUrl, safeEmbed } from "@/lib/embed";

const UPSTREAM = "https://embedmovies.org/inc/Ajax.php";
const POSTER = "https://image.tmdb.org/t/p/w500";
const BACKDROP = "https://image.tmdb.org/t/p/w1280";

type Lang = Record<string, string> | undefined;

type RawItem = {
  type?: string;
  id?: number | string;
  tmdb_id?: number | string;
  imdb_id?: string;
  is_adult?: boolean;
  is_anime?: boolean;
  is_dorama?: boolean;
  title?: Lang;
  excerpt?: Lang;
  release_date?: string;
  vote_average?: number;
  vote_count?: number;
  popularity?: number;
  season_count?: number;
  images?: { poster?: string; backdrop?: string };
  embed?: string;
  external_ids?: { tmdb?: number | string; imdb?: string };
};

type RawPage = {
  success?: boolean;
  page?: number;
  total_pages?: number;
  total_results?: number;
  results?: RawItem[];
};

const cache = new Map<string, { at: number; value: CatalogPage }>();
const TTL = 10 * 60 * 1000;
const EMPTY: CatalogPage = { items: [], page: 1, totalPages: 1, total: 0 };

function text(bag: Lang) {
  if (!bag) return "";
  return bag.pt || bag["pt-BR"] || bag.en || Object.values(bag).find((value) => value?.trim()) || "";
}

function image(base: string, path: string | undefined) {
  if (!path || !path.startsWith("/") || path.includes("://")) return "";
  return `${base}${path}`;
}

function kindFor(raw: RawItem, shelf: Shelf): Kind {
  if (raw.type === "movie") return "movie";
  if (raw.type === "tv") return "series";
  return shelf === "movie" ? "movie" : "series";
}

function badgeFor(raw: RawItem, shelf: Shelf, searching: boolean, kind: Kind) {
  if (raw.is_anime) return "Anime";
  if (raw.is_dorama) return "Dorama";
  if (!searching && shelf === "anime" && kind === "series") return "Anime";
  if (!searching && shelf === "dorama" && kind === "series") return "Dorama";
  return kind === "movie" ? "Filme" : "Série";
}

function mapItem(raw: RawItem, shelf: Shelf, searching: boolean): Title | null {
  if (raw.is_adult) return null;
  const kind = kindFor(raw, shelf);
  const tmdb = String(raw.external_ids?.tmdb ?? raw.tmdb_id ?? "").trim();
  const imdb = String(raw.external_ids?.imdb ?? raw.imdb_id ?? "").trim();
  const id = (kind === "movie" ? imdb || tmdb : tmdb || imdb || String(raw.id ?? "")).trim();
  if (!id) return null;
  const title = text(raw.title) || "Sem título";
  const original = raw.title?.en && raw.title.en !== title ? raw.title.en : title;
  const year = Number(String(raw.release_date || "").slice(0, 4)) || 0;
  const badge = badgeFor(raw, shelf, searching, kind);
  const backdrop = image(BACKDROP, raw.images?.backdrop);
  return {
    id,
    tmdb,
    imdb,
    kind,
    title,
    original,
    year,
    rating: Number(raw.vote_average) || 0,
    genres: [],
    blurb: text(raw.excerpt),
    poster: image(POSTER, raw.images?.poster),
    backdrop: backdrop || undefined,
    embed: safeEmbed(raw.embed) ?? embedUrl(kind, imdb || tmdb || id),
    badge,
    seasonCount: Math.max(0, Math.floor(Number(raw.season_count) || 0)),
    popularity: Number(raw.popularity) || 0,
    voteCount: Number(raw.vote_count) || 0,
  };
}

function fallbackTitle(kind: Kind, id: string): Title {
  if (sameTitle(INITIAL_TITLE, id)) return INITIAL_TITLE;
  const imdb = /^tt\d+$/i.test(id) ? id : "";
  const tmdb = /^\d+$/.test(id) ? id : "";
  return {
    id,
    tmdb,
    imdb,
    kind,
    title: kind === "movie" ? "Filme" : "Série",
    original: "",
    year: 0,
    rating: 0,
    genres: [],
    blurb: "",
    poster: "",
    embed: embedUrl(kind, id),
    badge: kind === "movie" ? "Filme" : "Série",
    seasonCount: kind === "series" ? 1 : 0,
    popularity: 0,
    voteCount: 0,
  };
}

export async function fetchCatalog(input: { shelf: Shelf; page: number; q: string }): Promise<CatalogPage> {
  const key = `${input.shelf}|${input.page}|${input.q.toLowerCase()}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.value;

  const body = new URLSearchParams();
  body.set("page", String(input.page));
  if (input.q) {
    body.set("type", "search");
    body.set("search", input.q);
  } else {
    body.set("type", input.shelf);
  }

  const response = await fetch(UPSTREAM, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "X-Requested-With": "XMLHttpRequest",
      Referer: "https://embedmovies.org/",
      "User-Agent": "CineRail/1.0",
    },
    body,
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error("Catálogo indisponível");
  const data = (await response.json()) as RawPage;
  const rawItems = Array.isArray(data.results) ? data.results : [];
  const searching = Boolean(input.q);
  const items = rawItems
    .map((raw) => mapItem(raw, input.shelf, searching))
    .filter((item): item is Title => item !== null);

  const value: CatalogPage = {
    items,
    page: Number(data.page) || input.page,
    totalPages: Math.max(1, Number(data.total_pages) || 1),
    total: Number(data.total_results) || items.length,
  };
  cache.set(key, { at: Date.now(), value });
  if (cache.size > 80) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  return value;
}

async function safePage(shelf: Shelf, page = 1) {
  try {
    return await fetchCatalog({ shelf, page, q: "" });
  } catch {
    return EMPTY;
  }
}

async function shelfSlice(shelf: Shelf, pages: number[]): Promise<ShelfSlice> {
  const batches = await Promise.all(pages.map((page) => safePage(shelf, page)));
  const seen = new Set<string>();
  const items: Title[] = [];
  let page = 1;
  let totalPages = 1;
  let total = 0;
  for (const batch of batches) {
    if (batch.page) page = batch.page;
    if (batch.totalPages) totalPages = batch.totalPages;
    if (batch.total) total = batch.total;
    for (const item of batch.items) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      items.push(item);
    }
  }
  return { items, page, totalPages, total };
}

export async function fetchHome(): Promise<HomeCatalog> {
  const { fetchExtraPage, fetchSeriesTrend } = await import("./sources.server");
  const [movie, tv, anime, dorama, trend, classic, series] = await Promise.all([
    shelfSlice("movie", [1, 2, 3]),
    shelfSlice("tv", [1, 2, 3]),
    shelfSlice("anime", [1, 2, 3]),
    shelfSlice("dorama", [1, 2, 3]),
    fetchExtraPage("trend", 1),
    fetchExtraPage("classic", 1),
    fetchSeriesTrend(1).catch(() => EMPTY),
  ]);
  const seen = new Set(tv.items.map((item) => item.id));
  const extraSeries = series.items.filter((item) => item.id && !seen.has(item.id));
  return {
    spotlight: INITIAL_TITLE,
    shelves: {
      trend,
      classic,
      movie,
      tv: {
        ...tv,
        items: [...tv.items, ...extraSeries],
        total: tv.total + extraSeries.length,
      },
      anime,
      dorama,
    },
  };
}

export async function findTitle(kind: Kind, id: string): Promise<Title> {
  if (sameTitle(INITIAL_TITLE, id) && kind === "movie") return INITIAL_TITLE;
  const { findClassicTitle, findTrendTitle } = await import("./sources.server");
  if (kind === "movie" && !/^(tt\d+|\d+)$/i.test(id)) {
    return (await findClassicTitle(id)) ?? fallbackTitle(kind, id);
  }
  try {
    const page = await fetchCatalog({
      shelf: kind === "movie" ? "movie" : "tv",
      page: 1,
      q: id,
    });
    const hit = page.items.find((item) => item.kind === kind && sameTitle(item, id));
    if (hit) return hit;
  } catch {
    if (/^tt\d+$/i.test(id)) return (await findTrendTitle(id)) ?? fallbackTitle(kind, id);
    return fallbackTitle(kind, id);
  }
  if (/^tt\d+$/i.test(id)) return (await findTrendTitle(id)) ?? fallbackTitle(kind, id);
  return fallbackTitle(kind, id);
}
