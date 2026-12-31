import { createServerFn } from "@tanstack/react-start";
import type { Kind, Shelf } from "@/data/catalog";

const SHELVES: Shelf[] = ["movie", "tv", "anime", "dorama"];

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
  const id = String(raw.id ?? "").trim().slice(0, 32);
  return { kind, id: /^(tt\d+|\d+)$/i.test(id) ? id : kind === "movie" ? "550" : "1" };
}

export const browseCatalog = createServerFn({ method: "GET" })
  .validator(parseInput)
  .handler(async ({ data }) => {
    const { fetchCatalog } = await import("./catalog.server");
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
