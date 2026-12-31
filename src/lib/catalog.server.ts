import type { CatalogPage, Kind, Shelf, Title } from "@/data/catalog";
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
  is_anime?: boolean;
  is_dorama?: boolean;
  title?: Lang;
  excerpt?: Lang;
  release_date?: string;
  vote_average?: number;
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

function text(bag: Lang) {
  if (!bag) return "";
  return bag.pt || bag["pt-BR"] || bag.en || Object.values(bag).find((v) => v?.trim()) || "";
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

function badgeFor(raw: RawItem, shelf: Shelf, searching: boolean) {
  if (raw.is_anime) return "Anime";
  if (raw.is_dorama) return "Dorama";
  const kind = kindFor(raw, shelf);
  if (!searching && shelf === "anime" && kind === "series") return "Anime";
  if (!searching && shelf === "dorama" && kind === "series") return "Dorama";
  return kind === "movie" ? "Filme" : "Série";
}

function mapItem(raw: RawItem, shelf: Shelf, searching: boolean): Title | null {
  const kind = kindFor(raw, shelf);
  const tmdb = raw.external_ids?.tmdb ?? raw.tmdb_id;
  const imdb = raw.external_ids?.imdb ?? raw.imdb_id;
  const id = String((kind === "movie" ? imdb || tmdb : tmdb || imdb) ?? raw.id ?? "").trim();
  if (!id) return null;
  const title = text(raw.title) || `Título ${id}`;
  const original = raw.title?.en && raw.title.en !== title ? raw.title.en : title;
  const year = Number(String(raw.release_date || "").slice(0, 4)) || 0;
  const badge = badgeFor(raw, shelf, searching);
  const backdrop = image(BACKDROP, raw.images?.backdrop);
  return {
    id,
    kind,
    title,
    original,
    year,
    rating: Number(raw.vote_average) || 0,
    genres: [badge],
    blurb: text(raw.excerpt) || "Toque para abrir no player da EmbedMovies.",
    poster: image(POSTER, raw.images?.poster),
    backdrop: backdrop || undefined,
    embed: safeEmbed(raw.embed) ?? embedUrl(kind, id),
    badge,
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
