import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Clapperboard, Play, Search, Star, X } from "lucide-react";
import { browseCatalog } from "@/lib/browse-catalog";
import {
  SHELVES,
  formatCount,
  type HomeCatalog,
  type Shelf,
  type ShelfSlice,
  type Title,
} from "@/data/catalog";

type View = "all" | Shelf;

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
      <span className="relative block overflow-hidden rounded-xl ring-1 ring-line sm:rounded-2xl">
        <Poster
          src={item.poster}
          title={item.title}
          className="aspect-2/3 w-full object-cover transition duration-200 group-hover:scale-105"
        />
        {showBadge ? (
          <span className="absolute top-1.5 left-1.5 rounded-full bg-bg/85 px-1.5 py-0.5 text-[10px] font-medium text-fg sm:top-2 sm:left-2 sm:px-2 sm:py-1 sm:text-xs">
            {item.badge}
          </span>
        ) : null}
        {item.blurb ? (
          <span className="absolute inset-x-0 bottom-0 hidden bg-bg/85 p-3 text-xs leading-snug text-fg lg:block lg:opacity-0 lg:transition lg:duration-200 lg:group-hover:opacity-100">
            <span className="line-clamp-3">{item.blurb}</span>
          </span>
        ) : null}
      </span>
      <span className="mt-1.5 block line-clamp-2 text-xs leading-tight font-medium text-fg sm:mt-2 sm:text-sm sm:leading-snug">{item.title}</span>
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

export function CinemaHome({ initial }: { initial: HomeCatalog }) {
  const [view, setView] = useState<View>("all");
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [shelves, setShelves] = useState(initial.shelves);
  const [pending, setPending] = useState<Shelf | "search" | null>(null);
  const [results, setResults] = useState<Title[]>([]);
  const [error, setError] = useState("");
  const sentinelRef = useRef<HTMLDivElement>(null);
  const shelvesRef = useRef(shelves);
  const lock = useRef(false);
  shelvesRef.current = shelves;
  const searching = Boolean(debounced);
  const visible: Shelf[] = view === "all" ? ["trend", "classic", "movie", "tv", "anime", "dorama"] : [view];
  const fillTarget = view === "all" ? 240 : 420;

  useEffect(() => {
    document.title = "CineRail";
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query.trim()), 350);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (!debounced) {
      setResults([]);
      setPending((current) => (current === "search" ? null : current));
      return;
    }
    let cancel = false;
    setPending("search");
    setError("");
    browseCatalog({ data: { shelf: "movie", page: 1, q: debounced } })
      .then(async (first) => {
        if (!cancel) setResults(first.items);
        const extraPages = Array.from(
          { length: Math.max(0, Math.min(first.totalPages, 3) - 1) },
          (_, index) => index + 2,
        );
        const rest = await Promise.all(
          extraPages.map((page) =>
            browseCatalog({ data: { shelf: "movie", page, q: debounced } }).catch(() => null),
          ),
        );
        const seen = new Set<string>();
        const items = [first, ...rest.filter((page) => page !== null)].flatMap((page) => page.items).filter((item) => {
          const key = `${item.kind}-${item.id}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
        if (!cancel) setResults(items);
      })
      .catch(() => {
        if (!cancel) {
          setResults([]);
          setError("A busca não respondeu.");
        }
      })
      .finally(() => {
        if (!cancel) setPending((current) => (current === "search" ? null : current));
      });
    return () => {
      cancel = true;
    };
  }, [debounced]);

  async function loadRound(targets: Shelf[]) {
    if (lock.current) return;
    const due = targets.filter((shelf) => {
      const slice = shelvesRef.current[shelf];
      return slice && slice.page < slice.totalPages;
    });
    if (!due.length) return;
    lock.current = true;
    setPending(due[0]);
    setError("");
    try {
      const updates = await Promise.all(
        due.map(async (shelf) => {
          const slice = shelvesRef.current[shelf];
          const pages = [1, 2, 3, 4]
            .map((step) => slice.page + step)
            .filter((page) => page <= slice.totalPages);
          const batches = await Promise.all(
            pages.map((page) => browseCatalog({ data: { shelf, page, q: "" } })),
          );
          return { shelf, batches, pages };
        }),
      );
      setShelves((current) => {
        const next = { ...current };
        for (const { shelf, batches, pages } of updates) {
          const prev = next[shelf];
          const seen = new Set(prev.items.map((item) => item.id));
          const extra = batches.flatMap((batch) => batch.items).filter((item) => {
            if (!item.id || seen.has(item.id)) return false;
            seen.add(item.id);
            return true;
          });
          const last = batches[batches.length - 1] ?? prev;
          next[shelf] = {
            items: [...prev.items, ...extra],
            page: last.page || prev.page + pages.length,
            totalPages: last.totalPages || prev.totalPages,
            total: last.total || prev.total,
          };
        }
        return next;
      });
    } catch {
      setError("A próxima página não carregou.");
    } finally {
      lock.current = false;
      setPending(null);
    }
  }

  useEffect(() => {
    if (searching || lock.current) return;
    const hungry = visible.filter((shelf) => {
      const slice = shelves[shelf];
      return slice.items.length < fillTarget && slice.page < slice.totalPages;
    });
    if (hungry.length) void loadRound(hungry);
  }, [view, searching, shelves, fillTarget]);

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || searching) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        const open = visible.filter((shelf) => shelvesRef.current[shelf].page < shelvesRef.current[shelf].totalPages);
        if (open.length) void loadRound(open);
      },
      { rootMargin: "1400px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [view, searching, shelves]);

  const spotlight = initial.spotlight;
  const spotHref = titleHref(spotlight);

  return (
    <div className="min-h-screen bg-bg text-fg">
      <header className="sticky top-0 z-30 border-b border-line bg-bg/90 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-3 py-2 sm:flex-row sm:items-center sm:gap-3 sm:px-4 sm:py-3">
          <Link to="/" className="flex shrink-0 items-center gap-2" onClick={() => setView("all")}>
            <span className="grid size-8 place-items-center rounded-lg bg-accent text-accent-ink sm:size-10 sm:rounded-xl">
              <Clapperboard className="size-4 sm:size-5" aria-hidden="true" />
            </span>
            <span className="font-display text-lg tracking-tight sm:text-xl">CineRail</span>
          </Link>
          <form className="relative min-w-0 sm:flex-1" role="search" onSubmit={(event) => event.preventDefault()}>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
            <input
              suppressHydrationWarning
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar"
              aria-label="Buscar em tudo"
              className="h-10 w-full rounded-full border border-line bg-surface pr-10 pl-9 text-base text-fg outline-none placeholder:text-muted sm:h-11 sm:pr-11 sm:pl-10"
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

      <main className="mx-auto max-w-6xl px-3 pb-10 sm:px-4 sm:pb-16">
        {searching ? null : (
          <>
        <div className="no-scrollbar -mx-4 mt-4 flex gap-2 overflow-x-auto px-4">
          <ShelfChip pressed={view === "all"} onClick={() => setView("all")}>
            Tudo
          </ShelfChip>
          {SHELVES.map((item) => (
            <ShelfChip key={item.id} pressed={view === item.id} onClick={() => setView(item.id)}>
              {`${item.label} · ${formatCount(shelves[item.id].total)}`}
            </ShelfChip>
          ))}
        </div>

        <section className="relative mt-3 overflow-hidden rounded-2xl ring-1 ring-line sm:mt-4 sm:rounded-3xl">
          {spotlight.backdrop || spotlight.poster ? (
            <img src={spotlight.backdrop || spotlight.poster} alt="" className="absolute inset-0 h-full w-full object-cover" />
          ) : null}
          <div className="absolute inset-0 bg-linear-to-t from-bg via-bg/80 to-bg/30" />
          <div className="relative flex flex-col justify-end gap-4 p-4 sm:flex-row sm:items-end sm:p-6">
            <div className="hidden w-28 shrink-0 overflow-hidden rounded-2xl ring-1 ring-line sm:block">
              <Poster src={spotlight.poster} title={spotlight.title} className="aspect-2/3 w-full object-cover" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="font-display text-2xl leading-tight tracking-tight text-balance sm:text-5xl sm:leading-none">
                {spotlight.title}
              </h1>
              <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted sm:mt-3 sm:text-sm">
                {spotlight.original !== spotlight.title ? <span>{spotlight.original}</span> : null}
                {spotlight.year ? <span>{spotlight.year}</span> : null}
                {spotlight.rating ? (
                  <span className="inline-flex items-center gap-1 text-fg">
                    <Star className="size-3.5 fill-accent text-accent" aria-hidden="true" />
                    {spotlight.rating.toFixed(1)}
                  </span>
                ) : null}
              </p>
              {spotlight.blurb ? <p className="mt-2 line-clamp-2 max-w-2xl text-sm text-fg/90 sm:mt-3 sm:text-base">{spotlight.blurb}</p> : null}
              <Link
                {...spotHref}
                className="mt-3 inline-flex h-10 items-center gap-2 rounded-full bg-accent px-4 text-sm font-semibold text-accent-ink sm:mt-4 sm:h-12 sm:px-5"
              >
                <Play className="size-4 fill-current" aria-hidden="true" />
                Assistir
              </Link>
            </div>
          </div>
        </section>
          </>
        )}

        {error ? <p className="mt-4 text-sm text-accent">{error}</p> : null}

        {searching ? (
          <section className="mt-8">
            <h2 className="font-display text-xl tracking-tight sm:text-3xl">Busca por “{debounced}”</h2>
            <p className="mt-1 text-sm text-muted">
              {pending === "search" ? "…" : `${formatCount(results.length)} em filmes, séries, animes e doramas`}
            </p>
            {!pending && !results.length ? (
              <p className="mt-3 text-sm text-muted">Nada com esse nome no catálogo.</p>
            ) : null}
            <div className="mt-3 grid grid-cols-3 gap-2 sm:mt-4 sm:grid-cols-4 sm:gap-3 lg:grid-cols-6">
              {results.map((item) => (
                <TitleCard key={`${item.kind}-${item.id}`} item={item} showBadge />
              ))}
            </div>
          </section>
        ) : (
          visible.map((shelf) => (
            <ShelfBlock
              key={shelf}
              shelf={shelf}
              slice={shelves[shelf]}
              loading={pending === shelf}
              showBadge={view === "all" || shelf === "trend" || shelf === "classic"}
              onMore={() => void loadRound([shelf])}
            />
          ))
        )}
        {!searching ? <div ref={sentinelRef} className="h-8" /> : null}
      </main>

      <footer className="border-t border-line">
        <p className="mx-auto max-w-6xl px-4 py-8 text-sm text-muted">
          CineRail · EmbedMovies, Cinemeta e Internet Archive.
        </p>
      </footer>
    </div>
  );
}

function ShelfBlock({
  shelf,
  slice,
  loading,
  showBadge,
  onMore,
}: {
  shelf: Shelf;
  slice: ShelfSlice;
  loading: boolean;
  showBadge: boolean;
  onMore: () => void;
}) {
  const label = SHELVES.find((item) => item.id === shelf)?.label ?? "Catálogo";
  const more = slice.page < slice.totalPages;
  return (
    <section className="mt-6 sm:mt-8">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-xl tracking-tight sm:text-3xl">{label}</h2>
        <p className="shrink-0 text-xs whitespace-nowrap text-muted sm:text-sm">
          {formatCount(slice.items.length)} de {formatCount(slice.total)}
        </p>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 sm:mt-4 sm:grid-cols-4 sm:gap-3 lg:grid-cols-6">
        {slice.items.map((item) => (
          <TitleCard key={`${shelf}-${item.id}`} item={item} showBadge={showBadge} />
        ))}
        {loading
          ? Array.from({ length: 6 }, (_, index) => (
              <div key={index} className="aspect-2/3 animate-pulse rounded-2xl bg-surface" />
            ))
          : null}
      </div>
      {more ? (
        <button
          type="button"
          onClick={onMore}
          disabled={loading}
          className="mt-4 h-11 rounded-full bg-surface px-5 text-sm font-semibold text-fg ring-1 ring-line disabled:opacity-60"
        >
          {loading ? "Carregando…" : `Carregar mais ${label.toLowerCase()}`}
        </button>
      ) : slice.items.length ? (
        <p className="mt-4 text-sm text-muted">Catálogo completo.</p>
      ) : (
        <p className="mt-4 text-sm text-muted">Nada nesta prateleira agora.</p>
      )}
    </section>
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
      className={`h-9 shrink-0 rounded-full px-3 text-xs font-medium whitespace-nowrap sm:h-11 sm:px-4 sm:text-sm ${
        pressed ? "bg-accent text-accent-ink" : "bg-surface text-fg ring-1 ring-line"
      }`}
    >
      {children}
    </button>
  );
}
