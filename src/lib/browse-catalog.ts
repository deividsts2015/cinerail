import { createServerFn } from "@tanstack/react-start";
import type { Shelf } from "@/data/catalog";

const SHELVES: Shelf[] = ["movie", "tv", "anime", "dorama"];

function parseInput(input: unknown) {
  const raw = (input ?? {}) as { shelf?: string; page?: number; q?: string };
  const shelf = SHELVES.includes(raw.shelf as Shelf) ? (raw.shelf as Shelf) : "movie";
  const page = Math.max(1, Math.min(700, Math.floor(Number(raw.page) || 1)));
  const q = String(raw.q ?? "").trim().slice(0, 80);
  return { shelf, page, q };
}

export const browseCatalog = createServerFn({ method: "GET" })
  .validator(parseInput)
  .handler(async ({ data }) => {
    const { fetchCatalog } = await import("./catalog.server");
    return fetchCatalog(data);
  });
