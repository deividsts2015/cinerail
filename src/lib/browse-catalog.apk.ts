import type { Kind, Shelf } from "@/data/catalog";
import { fetchCatalog, fetchHome, findTitle } from "@/lib/catalog.server";
import { fetchExtraPage, rankTitles, searchExtras } from "@/lib/sources.server";

const SHELVES: Shelf[] = ["trend", "classic", "movie", "tv", "anime", "dorama"];

function parseInput(input: unknown) {
  const raw = (input ?? {}) as { shelf?: string; page?: number; q?: string };
  const shelf = SHELVES.includes(raw.shelf as Shelf) ? (raw.shelf as Shelf) : "movie";
  const page = Math.max(1, Math.min(700, Math.floor(Number(raw.page) || 1)));
  const q = String(raw.q ?? "").trim().slice(0, 80);
  return { shelf, page, q };
}

function parseTitle(input: unknown) {
  const raw = (input ?? {}) as { kind?: string; id?: string };
  const kind: Kind = raw.kind === "series" ? "series" : "movie";
  const id = String(raw.id ?? "").trim().slice(0, 80);
  if (/^(tt\d+|\d+)$/i.test(id)) return { kind, id };
  if (kind === "movie" && /^[A-Za-z0-9][A-Za-z0-9._-]{1,79}$/.test(id) && !id.includes("..")) {
    return { kind, id };
  }
  return { kind, id: kind === "movie" ? "550" : "1" };
}

export async function browseCatalog(input: { data: unknown }) {
  const data = parseInput(input.data);
  if (data.q) {
    let base = { items: [] as Awaited<ReturnType<typeof fetchCatalog>>["items"], page: data.page, totalPages: 1, total: 0 };
    try {
      base = await fetchCatalog(data);
    } catch {
      base = { items: [], page: data.page, totalPages: 1, total: 0 };
    }
    if (data.page !== 1) return base;
    const extra = await searchExtras(data.q);
    const items = rankTitles([...extra, ...base.items], data.q);
    return { ...base, items, total: Math.max(base.total, items.length) };
  }
  if (data.shelf === "trend" || data.shelf === "classic") return fetchExtraPage(data.shelf, data.page);
  return fetchCatalog(data);
}

export function loadHome() {
  return fetchHome();
}

export function loadTitle(input: { data: unknown }) {
  const data = parseTitle(input.data);
  return findTitle(data.kind, data.id);
}
