import { createServerFn } from "@tanstack/react-start";
import type { Kind, Shelf } from "@/data/catalog";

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

export const browseCatalog = createServerFn({ method: "GET" })
  .validator(parseInput)
  .handler(async ({ data }) => {
    const { fetchCatalog } = await import("./catalog.server");
    const { fetchExtraPage, searchExtras } = await import("./sources.server");
    if (data.q) {
      const base = await fetchCatalog(data);
      if (data.page !== 1) return base;
      const extra = await searchExtras(data.q);
      const seen = new Set(base.items.map((item) => item.id));
      const items = [...extra.filter((item) => !seen.has(item.id)), ...base.items];
      return { ...base, items, total: base.total + extra.length };
    }
    if (data.shelf === "trend" || data.shelf === "classic") return fetchExtraPage(data.shelf, data.page);
    return fetchCatalog(data);
  });

export const loadHome = createServerFn({ method: "GET" }).handler(async () => {
  const { fetchHome } = await import("./catalog.server");
  return fetchHome();
});

export const loadTitle = createServerFn({ method: "GET" })
  .validator(parseTitle)
  .handler(async ({ data }) => {
    const { findTitle } = await import("./catalog.server");
    return findTitle(data.kind, data.id);
  });
