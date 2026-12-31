import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Clapperboard, Play, Search, Star, X } from "lucide-react";
import { browseCatalog } from "@/lib/browse-catalog";
import {
  SHELVES,
  formatCount,
  type HomeCatalog,
  type Shelf,
  type Title,
} from "@/data/catalog";

type View = "home" | Shelf;

function Poster({ src, title, className }: { src: string; title: string; className?: string }) {
  const [ok, setOk] = useState(Boolean(src));
  if (!src || !ok) {
    return (
      <div className={`grid place-items-center bg-surface px-3 text-center text-fg ${className ?? ""}`}>
        <span className="font-display text-lg leading-tight">{title}</span>
      </div>
    );
  }
  return <img src={src} alt="" className={className} loading="lazy" onError={() => setOk(false)} />;
}

function titleHref(item: Title) {
  if (item.kind === "series") {
    return { to: "/serie/$id" as const, params: { id: item.id }, search: { t: 1, e: 1 } };
  }
  return { to: "/filme/$id" as const, params: { id: item.id } };
}

function TitleCard({ item, showBadge }: { item: Title; showBadge?: boolean }) {
  const href = titleHref(item);
  return (
    <Link {...href} className="group block w-full text-left" aria-label={`Assistir ${item.title}`}>
      <span className="relative block overflow-hidden rounded-2xl ring-1 ring-line">
        <Poster
          src={item.poster}
          title={item.title}
          className="aspect-2/3 w-full object-cover transition duration-200 group-hover:scale-105"
        />
        {showBadge ? (
          <span className="absolute top-2 left-2 rounded-full bg-bg/85 px-2 py-1 text-xs font-medium text-fg">
            {item.badge}
          </span>
        ) : null}
        {item.blurb ? (
          <span className="absolute inset-x-0 bottom-0 hidden bg-bg/85 p-3 text-xs leading-snug text-fg lg:block lg:opacity-0 lg:transition lg:duration-200 lg:group-hover:opacity-100">
            <span className="line-clamp-3">{item.blurb}</span>
          </span>
        ) : null}
      </span>
      <span className="mt-2 block line-clamp-2 text-sm leading-snug font-medium text-fg">{item.title}</span>
      <span className="mt-0.5 flex items-center gap-1 text-xs text-muted">
        <span>{item.year || "—"}</span>
        {item.rating ? (
          <>
            <Star className="size-3 fill-accent text-accent" aria-hidden="true" />
            <span>{item.rating.toFixed(1)}</span>
          </>
        ) : null}
      </span>
    </Link>
  );
}

function onShelf(item: Title, shelf: Shelf) {
  if (shelf === "anime") return item.badge === "Anime";
  if (shelf === "dorama") return item.badge === "Dorama";
  if (shelf === "movie") return item.kind === "movie";
  return item.kind === "series" && item.badge !== "Anime" && item.badge !== "Dorama";
}

export function CinemaHome({ initial }: { initial: HomeCatalog }) {
  const [view, setView] = useState<View>("home");
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [items, setItems] = useState<Title[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const sentinelRef = useRef<HTMLDivElement>(null);
  const gen = useRef(0);
  const busy = useRef(false);
  const shelf: Shelf = view === "home" ? "movie" : view;
  const shelfLabel = SHELVES.find((item) => item.id === shelf)?.label ?? "Catálogo";
  const searching = Boolean(debounced);
  const trendingSame = initial.trending.every((item, index) => item.id === initial.fresh[index]?.id);

  useEffect(() => {
    document.title = "CineRail";
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query.trim()), 350);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (view === "home" && !searching) return;
    const current = ++gen.current;
    setLoading(true);
    setError("");
    browseCatalog({ data: { shelf, page: 1, q: debounced } })
      .then((result) => {
        if (current !== gen.current) return;
        const next = searching && view !== "home" ? result.items.filter((item) => onShelf(item, shelf)) : result.items;
        setItems(next);
        setPage(result.page);
        setTotalPages(result.totalPages);
        setTotal(searching && view !== "home" ? next.length : result.total);
      })
      .catch(() => {
        if (current !== gen.current) return;
        setItems([]);
        setError("O catálogo não respondeu. Tente de novo.");
      })
      .finally(() => {
        if (current === gen.current) setLoading(false);
      });
  }, [view, debounced, searching, shelf]);

  async function loadMore() {
    if (busy.current || loading || view === "home" || searching || page >= totalPages) return;
    busy.current = true;
    const current = gen.current;
    try {
      const result = await browseCatalog({ data: { shelf, page: page + 1, q: "" } });
      if (current !== gen.current) return;
      setItems((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        return [...prev, ...result.items.filter((item) => !seen.has(item.id))];
      });
      setPage(result.page);
      setTotalPages(result.totalPages);
      setTotal(result.total);
    } catch {
      if (current === gen.current) setError("A próxima página não carregou.");
    } finally {
      busy.current = false;
    }
  }

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || view === "home" || searching) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void loadMore();
      },
      { rootMargin: "480px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [view, searching, page, totalPages, loading, shelf]);

  function openShelf(next: Shelf) {
    setView(next);
    window.requestAnimationFrame(() => {
      document.getElementById("cartaz")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  const spotlight = initial.spotlight;
  const spotHref = titleHref(spotlight);

  return (
    <div className="min-h-screen bg-bg text-fg">
      <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <Link to="/" className="flex shrink-0 items-center gap-2" onClick={() => setView("home")}>
            <span className="grid size-10 place-items-center rounded-xl bg-accent text-accent-ink">
              <Clapperboard className="size-5" aria-hidden="true" />
            </span>
            <span className="font-display text-xl tracking-tight">CineRail</span>
          </Link>
          <form className="relative min-w-0 flex-1" role="search" onSubmit={(event) => event.preventDefault()}>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
            <input
              suppressHydrationWarning
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={view === "home" ? "Buscar no catálogo" : `Buscar em ${shelfLabel.toLowerCase()}`}
              aria-label="Buscar no catálogo"
              className="h-11 w-full rounded-full border border-line bg-surface pr-11 pl-10 text-base text-fg outline-none placeholder:text-muted"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute top-1/2 right-1 grid size-9 -translate-y-1/2 place-items-center rounded-full text-muted"
                aria-label="Limpar busca"
              >
                <X className="size-4" />
              </button>
            ) : null}
          </form>
        </div>
      </header>

      <main id="cartaz" className="mx-auto max-w-6xl scroll-mt-24 px-4 pb-16">
        <div className="no-scrollbar -mx-4 mt-4 flex gap-2 overflow-x-auto px-4">
          <ShelfChip pressed={view === "home"} onClick={() => setView("home")}>
            Início
          </ShelfChip>
          {SHELVES.map((item) => (
            <ShelfChip key={item.id} pressed={view === item.id} onClick={() => setView(item.id)}>
              {item.label}
            </ShelfChip>
          ))}
        </div>

        {view === "home" && !searching ? (
          <>
            <section className="relative mt-4 overflow-hidden rounded-3xl ring-1 ring-line">
              {spotlight.backdrop || spotlight.poster ? (
                <img
                  src={spotlight.backdrop || spotlight.poster}
                  alt=""
                  className="absolute inset-0 h-full w-full object-cover"
                />
              ) : null}
              <div className="absolute inset-0 bg-linear-to-t from-bg via-bg/75 to-bg/25" />
              <div className="relative flex min-h-112 flex-col justify-end gap-6 p-4 sm:p-8 lg:flex-row lg:items-end">
                <div className="hidden w-44 shrink-0 overflow-hidden rounded-2xl ring-1 ring-line lg:block">
                  <Poster src={spotlight.poster} title={spotlight.title} className="aspect-2/3 w-full object-cover" />
                </div>
                <div className="min-w-0 flex-1">
                  <h1 className="font-display text-5xl leading-none tracking-tight text-balance sm:text-6xl">
                    {spotlight.title}
                  </h1>
                  <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
                    {spotlight.original !== spotlight.title ? <span>{spotlight.original}</span> : null}
                    {spotlight.year ? <span>{spotlight.year}</span> : null}
                    {spotlight.rating ? (
                      <span className="inline-flex items-center gap-1 text-fg">
                        <Star className="size-3.5 fill-accent text-accent" aria-hidden="true" />
                        {spotlight.rating.toFixed(1)}
                      </span>
                    ) : null}
                    {spotlight.genres.length ? <span>{spotlight.genres.join(" · ")}</span> : null}
                    {spotlight.badge !== "Filme" ? <span>{spotlight.badge}</span> : null}
                  </p>
                  {spotlight.blurb ? (
                    <p className="mt-3 line-clamp-3 max-w-2xl text-base text-fg/90">{spotlight.blurb}</p>
                  ) : null}
                  <Link
                    {...spotHref}
                    className="mt-5 inline-flex h-12 items-center gap-2 rounded-full bg-accent px-5 text-sm font-semibold text-accent-ink"
                  >
                    <Play className="size-4 fill-current" aria-hidden="true" />
                    Assistir
                  </Link>
                </div>
              </div>
            </section>
            <p className="mt-4 text-sm text-muted">
              {formatCount(initial.totals.movie)} filmes · {formatCount(initial.totals.tv)} séries ·{" "}
              {formatCount(initial.totals.anime)} animes · {formatCount(initial.totals.dorama)} doramas
            </p>
            {!trendingSame ? (
              <Rail title="Em alta" items={initial.trending} onOpen={() => openShelf("movie")} />
            ) : null}
            <Rail title="Lançamentos" items={initial.fresh} onOpen={() => openShelf("movie")} />
            <Rail title="Séries" items={initial.series} onOpen={() => openShelf("tv")} />
            <Rail title="Animes" items={initial.anime} onOpen={() => openShelf("anime")} />
            <Rail title="Doramas" items={initial.dorama} onOpen={() => openShelf("dorama")} />
          </>
        ) : (
          <section className="mt-8">
            <div className="flex items-baseline justify-between gap-3">
              <h1 className="font-display text-4xl tracking-tight">
                {searching ? `Busca por “${debounced}”` : shelfLabel}
              </h1>
              <p className="text-sm text-muted">
                {loading && !items.length ? "…" : `${formatCount(total)} ${searching ? "nesta busca" : shelfLabel.toLowerCase()}`}
              </p>
            </div>
            {searching && view !== "home" && !loading && items.length === 0 && !error ? (
              <p className="mt-3 text-sm text-muted">
                Nada em {shelfLabel.toLowerCase()}.{" "}
                <button type="button" onClick={() => setView("home")} className="font-medium text-fg">
                  Buscar em tudo
                </button>
              </p>
            ) : null}
            {error ? <p className="mt-3 text-sm text-accent">{error}</p> : null}
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {items.map((item) => (
                <TitleCard key={`${item.kind}-${item.id}`} item={item} showBadge={searching} />
              ))}
              {loading
                ? Array.from({ length: 6 }, (_, index) => (
                    <div key={index} className="aspect-2/3 animate-pulse rounded-2xl bg-surface" />
                  ))
                : null}
            </div>
            {!searching && view !== "home" ? <div ref={sentinelRef} className="h-8" /> : null}
          </section>
        )}
      </main>

      <footer className="border-t border-line">
        <p className="mx-auto max-w-6xl px-4 py-8 text-sm text-muted">
          CineRail · os vídeos abrem no player da EmbedMovies.
        </p>
      </footer>
    </div>
  );
}

function ShelfChip({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={pressed}
      className={`h-11 shrink-0 rounded-full px-4 text-sm font-medium ${
        pressed ? "bg-accent text-accent-ink" : "bg-surface text-fg ring-1 ring-line"
      }`}
    >
      {children}
    </button>
  );
}

function Rail({ title, items, onOpen }: { title: string; items: Title[]; onOpen: () => void }) {
  if (!items.length) return null;
  return (
    <section className="mt-10">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-3xl tracking-tight">{title}</h2>
        <button type="button" onClick={onOpen} className="text-sm font-medium text-muted">
          Ver tudo
        </button>
      </div>
      <div className="no-scrollbar -mx-4 mt-4 flex gap-3 overflow-x-auto px-4 pb-2">
        {items.map((item) => (
          <div key={`${title}-${item.id}`} className="w-32 shrink-0 sm:w-36">
            <TitleCard item={item} />
          </div>
        ))}
      </div>
    </section>
  );
}
