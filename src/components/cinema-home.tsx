import { useEffect, useRef, useState } from "react";
import { Check, Clapperboard, Copy, Film, Play, Search, Star, Tv, X } from "lucide-react";
import { browseCatalog } from "@/lib/browse-catalog";
import { INITIAL_TITLE, SHELVES, type Shelf, type Title } from "@/data/catalog";
import { isMediaId, sessionUrl } from "@/lib/embed";

function Poster({
  src,
  title,
  className,
}: {
  src: string;
  title: string;
  className?: string;
}) {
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

function TitleCard({
  item,
  active,
  onPick,
}: {
  item: Title;
  active: boolean;
  onPick: (item: Title) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onPick(item)}
      className="w-full text-left"
      aria-pressed={active}
      aria-label={`Assistir ${item.title}`}
    >
      <span
        className={`relative block overflow-hidden rounded-2xl ${
          active ? "ring-2 ring-accent" : "ring-1 ring-line"
        }`}
      >
        <Poster src={item.poster} title={item.title} className="aspect-2/3 w-full object-cover" />
        <span className="absolute top-2 left-2 rounded-full bg-bg/85 px-2 py-1 text-xs font-medium text-fg">
          {item.badge}
        </span>
      </span>
      <span className="mt-2 block line-clamp-2 text-sm leading-snug font-medium text-fg">{item.title}</span>
      <span className="mt-0.5 block text-xs text-muted">
        {item.year || "—"}
        {active ? " · na sala" : ""}
      </span>
    </button>
  );
}

function formatCount(value: number) {
  return new Intl.NumberFormat("pt-BR").format(value);
}

export function CinemaHome() {
  const [active, setActive] = useState<Title>(INITIAL_TITLE);
  const [season, setSeason] = useState(1);
  const [episode, setEpisode] = useState(1);
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [shelf, setShelf] = useState<Shelf>("movie");
  const [items, setItems] = useState<Title[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [armed, setArmed] = useState(false);
  const [playerReady, setPlayerReady] = useState(false);
  const [customKind, setCustomKind] = useState<"movie" | "series">("movie");
  const [customId, setCustomId] = useState("");
  const [customSeason, setCustomSeason] = useState(1);
  const [customEpisode, setCustomEpisode] = useState(1);
  const [idError, setIdError] = useState("");
  const stageRef = useRef<HTMLElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const gen = useRef(0);
  const busy = useRef(false);

  const url = sessionUrl(active, active.kind === "series" ? season : 1, active.kind === "series" ? episode : 1);
  const shelfLabel = SHELVES.find((item) => item.id === shelf)?.label ?? "Catálogo";

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query.trim()), 350);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (!armed) return;
    setPlayerReady(false);
    const timer = window.setTimeout(() => setPlayerReady(true), 2400);
    return () => window.clearTimeout(timer);
  }, [url, armed]);

  useEffect(() => {
    document.title = `${active.title} · CineRail`;
  }, [active.title]);

  useEffect(() => {
    const current = ++gen.current;
    setLoading(true);
    setError("");
    browseCatalog({ data: { shelf, page: 1, q: debounced } })
      .then((result) => {
        if (current !== gen.current) return;
        setItems(result.items);
        setPage(result.page);
        setTotalPages(result.totalPages);
        setTotal(result.total);
      })
      .catch(() => {
        if (current !== gen.current) return;
        setItems([]);
        setError("Não consegui falar com o catálogo agora. Tente de novo.");
      })
      .finally(() => {
        if (current === gen.current) setLoading(false);
      });
  }, [shelf, debounced]);

  async function loadMore() {
    if (busy.current || loading || page >= totalPages) return;
    busy.current = true;
    const current = gen.current;
    const next = page + 1;
    setLoadingMore(true);
    try {
      const result = await browseCatalog({ data: { shelf, page: next, q: debounced } });
      if (current !== gen.current) return;
      setItems((prev) => {
        const seen = new Set(prev.map((item) => `${item.kind}:${item.id}`));
        return [...prev, ...result.items.filter((item) => !seen.has(`${item.kind}:${item.id}`))];
      });
      setPage(result.page);
      setTotalPages(result.totalPages);
      setTotal(result.total);
    } catch {
      if (current === gen.current) setError("A próxima página não carregou.");
    } finally {
      busy.current = false;
      if (current === gen.current) setLoadingMore(false);
    }
  }

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void loadMore();
      },
      { rootMargin: "400px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [page, totalPages, loading, shelf, debounced]);

  function select(item: Title) {
    setActive(item);
    setSeason(1);
    setEpisode(1);
    setIdError("");
    setArmed(true);
    window.requestAnimationFrame(() => {
      stageRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function openById() {
    const raw = customId.trim();
    if (!isMediaId(raw)) {
      setIdError("Use o ID do TMDB, como 550, ou do IMDB, como tt0137523.");
      return;
    }
    const kind = customKind;
    setActive({
      id: raw,
      kind,
      title: kind === "movie" ? `Filme ${raw}` : `Série ${raw}`,
      original: "ID livre",
      year: 0,
      rating: 0,
      genres: [kind === "movie" ? "Filme" : "Série"],
      blurb: "Player montado direto na URL da EmbedMovies com o identificador que você informou.",
      poster: "",
      embed: "",
      badge: kind === "movie" ? "Filme" : "Série",
    });
    setSeason(kind === "series" ? customSeason : 1);
    setEpisode(kind === "series" ? customEpisode : 1);
    setArmed(true);
    setIdError("");
    window.requestAnimationFrame(() => {
      stageRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  async function copyUrl() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  const wash = active.backdrop || active.poster;
  const snippet = `<iframe src="${url}" allow="autoplay; fullscreen" allowfullscreen></iframe>`;
  const heading = debounced
    ? `${formatCount(total)} resultados`
    : `${formatCount(total)} ${shelfLabel.toLowerCase()}`;

  return (
    <div className="min-h-screen bg-bg text-fg">
      <a
        href="#sala"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-accent focus:px-4 focus:py-2 focus:text-accent-ink"
      >
        Ir para a sala
      </a>
      <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <a href="/" className="flex shrink-0 items-center gap-2">
            <span className="grid size-10 place-items-center rounded-xl bg-accent text-accent-ink">
              <Clapperboard className="size-5" aria-hidden="true" />
            </span>
            <span className="leading-none">
              <span className="block font-display text-xl tracking-tight">CineRail</span>
              <span className="block text-xs text-muted">sala de sessões</span>
            </span>
          </a>
          <form className="relative min-w-0 flex-1" role="search" onSubmit={(event) => event.preventDefault()}>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              suppressHydrationWarning
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar no catálogo"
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

      <main className="mx-auto max-w-6xl px-4 pb-16">
        <section id="sala" ref={stageRef} className="scroll-mt-24 pt-6">
          <div className="relative overflow-hidden rounded-3xl border border-line">
            {wash ? (
              <div
                className="absolute inset-0 scale-110 bg-cover bg-center opacity-40 blur-2xl"
                style={{ backgroundImage: `url("${wash}")` }}
                aria-hidden="true"
              />
            ) : null}
            <div className="absolute inset-0 bg-linear-to-b from-bg/40 via-bg/80 to-bg" />
            <div className="relative grid gap-6 p-4 sm:p-6 lg:grid-cols-[240px_1fr] lg:p-8">
              <div className="hidden lg:block">
                <div className="overflow-hidden rounded-2xl ring-1 ring-line">
                  <Poster src={active.poster} title={active.title} className="aspect-2/3 w-full object-cover" />
                </div>
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold tracking-widest text-accent uppercase">
                  {active.id === "550" ? "Filme inicial · TMDB 550" : "Agora na sala"}
                </p>
                <h1 className="mt-2 font-display text-4xl leading-none tracking-tight text-balance sm:text-5xl">
                  {active.title}
                </h1>
                <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
                  {active.original !== active.title ? <span>{active.original}</span> : null}
                  {active.year ? <span>{active.year}</span> : null}
                  {active.rating ? (
                    <span className="inline-flex items-center gap-1 text-fg">
                      <Star className="size-3.5 fill-accent text-accent" aria-hidden="true" />
                      {active.rating.toFixed(1)}
                    </span>
                  ) : null}
                  <span>{active.genres.join(" · ")}</span>
                </p>
                <p className="mt-3 max-w-2xl text-base text-fg/90">{active.blurb}</p>

                <div className="screen relative mt-5 overflow-hidden rounded-2xl border border-line bg-bg">
                  <div className="flex items-center justify-between gap-3 border-b border-line px-3 py-2 text-xs text-muted">
                    <span className="inline-flex items-center gap-1.5">
                      {active.kind === "series" ? (
                        <Tv className="size-3.5" aria-hidden="true" />
                      ) : (
                        <Film className="size-3.5" aria-hidden="true" />
                      )}
                      EmbedMovies
                    </span>
                    <span className="truncate">{url.replace("https://", "")}</span>
                  </div>
                  <div className="relative aspect-video bg-surface">
                    {armed ? (
                      <>
                        {active.poster && !playerReady ? (
                          <img src={active.poster} alt="" className="absolute inset-0 h-full w-full object-cover opacity-50" />
                        ) : null}
                        {!playerReady ? (
                          <p className="absolute inset-0 grid place-items-center text-sm text-fg">Abrindo a sessão…</p>
                        ) : null}
                        <iframe
                          key={url}
                          src={url}
                          title={`Player de ${active.title}`}
                          className={`absolute inset-0 h-full w-full border-0 transition-opacity duration-300 ${
                            playerReady ? "opacity-100" : "opacity-0"
                          }`}
                          allow="autoplay; fullscreen"
                          allowFullScreen
                          onLoad={() => setPlayerReady(true)}
                        />
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setArmed(true)}
                        className="absolute inset-0 flex flex-col items-center justify-center gap-3"
                      >
                        {active.poster ? (
                          <img src={active.poster} alt="" className="absolute inset-0 h-full w-full object-cover opacity-60" />
                        ) : null}
                        <span className="absolute inset-0 bg-bg/45" />
                        <span className="relative grid size-16 place-items-center rounded-full bg-accent text-accent-ink">
                          <Play className="size-7 fill-current" aria-hidden="true" />
                        </span>
                        <span className="relative text-sm font-semibold text-fg">Assistir {active.title}</span>
                      </button>
                    )}
                  </div>
                </div>

                {active.kind === "series" ? (
                  <div className="mt-4 flex flex-wrap items-end gap-3">
                    <label className="text-xs text-muted">
                      Temporada
                      <input
                        suppressHydrationWarning
                        type="number"
                        min={1}
                        max={40}
                        inputMode="numeric"
                        value={season}
                        onChange={(event) => {
                          const next = Number(event.target.value);
                          if (Number.isFinite(next) && next >= 1) setSeason(Math.floor(next));
                        }}
                        className="mt-1 block h-11 w-20 rounded-xl border border-line bg-surface px-3 text-base text-fg"
                      />
                    </label>
                    <label className="text-xs text-muted">
                      Episódio
                      <input
                        suppressHydrationWarning
                        type="number"
                        min={1}
                        max={50}
                        inputMode="numeric"
                        value={episode}
                        onChange={(event) => {
                          const next = Number(event.target.value);
                          if (Number.isFinite(next) && next >= 1) setEpisode(Math.floor(next));
                        }}
                        className="mt-1 block h-11 w-20 rounded-xl border border-line bg-surface px-3 text-base text-fg"
                      />
                    </label>
                  </div>
                ) : null}

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={copyUrl}
                    className="inline-flex h-11 items-center gap-2 rounded-full bg-accent px-4 text-sm font-semibold text-accent-ink"
                  >
                    {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
                    {copied ? "Link copiado" : "Copiar embed"}
                  </button>
                  <p className="text-xs text-muted">O iframe é da EmbedMovies. A CineRail não hospeda o arquivo.</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="mt-8">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold tracking-widest text-accent uppercase">Catálogo completo</p>
              <h2 className="mt-1 font-display text-3xl tracking-tight">{loading && !items.length ? "Carregando…" : heading}</h2>
            </div>
            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
              {SHELVES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setShelf(item.id)}
                  className={`h-11 shrink-0 rounded-full px-4 text-sm font-medium ${
                    shelf === item.id && !debounced ? "bg-accent text-accent-ink" : "bg-surface text-fg ring-1 ring-line"
                  }`}
                  aria-pressed={shelf === item.id}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {error ? (
            <p className="mt-4 text-sm text-accent">{error}</p>
          ) : null}

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {items.map((item) => (
              <TitleCard
                key={`${item.kind}-${item.id}`}
                item={item}
                active={item.id === active.id && item.kind === active.kind}
                onPick={select}
              />
            ))}
            {loading
              ? Array.from({ length: 6 }, (_, index) => (
                  <div key={index} className="aspect-2/3 animate-pulse rounded-2xl bg-surface" />
                ))
              : null}
          </div>

          {!loading && !items.length && !error ? (
            <p className="mt-4 text-sm text-muted">Nenhum título com esse nome. Tente outro, ou cole um ID abaixo.</p>
          ) : null}

          <div ref={sentinelRef} className="h-8" />
          {page < totalPages ? (
            <button
              type="button"
              onClick={() => void loadMore()}
              disabled={loadingMore}
              className="h-11 rounded-full bg-surface px-5 text-sm font-semibold text-fg ring-1 ring-line disabled:opacity-60"
            >
              {loadingMore ? "Carregando…" : `Carregar mais · página ${page} de ${formatCount(totalPages)}`}
            </button>
          ) : items.length ? (
            <p className="text-sm text-muted">Fim desta lista. Role as páginas ou mude de prateleira.</p>
          ) : null}
        </section>

        <section className="mt-10 rounded-3xl border border-line bg-surface p-4 sm:p-5">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-xs font-semibold tracking-widest text-accent uppercase">Qualquer ID</p>
              <h2 className="mt-1 font-display text-2xl tracking-tight">Abrir pelo TMDB ou IMDB</h2>
            </div>
            <p className="max-w-sm text-sm text-muted">
              Se o título não aparecer na busca, cole o número. Filmes e séries aceitam TMDB ou IMDB.
            </p>
          </div>
          <form
            className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end"
            onSubmit={(event) => {
              event.preventDefault();
              openById();
            }}
          >
            <div className="flex h-11 rounded-full border border-line bg-bg p-1">
              <button
                type="button"
                onClick={() => setCustomKind("movie")}
                className={`rounded-full px-4 text-sm font-medium ${
                  customKind === "movie" ? "bg-accent text-accent-ink" : "text-muted"
                }`}
              >
                Filme
              </button>
              <button
                type="button"
                onClick={() => setCustomKind("series")}
                className={`rounded-full px-4 text-sm font-medium ${
                  customKind === "series" ? "bg-accent text-accent-ink" : "text-muted"
                }`}
              >
                Série
              </button>
            </div>
            <label className="min-w-0 flex-1 text-xs text-muted">
              ID
              <input
                suppressHydrationWarning
                value={customId}
                onChange={(event) => setCustomId(event.target.value)}
                placeholder="550 ou tt0137523"
                className="mt-1 block h-11 w-full rounded-xl border border-line bg-bg px-3 text-base text-fg"
              />
            </label>
            {customKind === "series" ? (
              <>
                <label className="text-xs text-muted">
                  Temp.
                  <input
                    suppressHydrationWarning
                    type="number"
                    min={1}
                    value={customSeason}
                    onChange={(event) => setCustomSeason(Math.max(1, Number(event.target.value) || 1))}
                    className="mt-1 block h-11 w-20 rounded-xl border border-line bg-bg px-3 text-base text-fg"
                  />
                </label>
                <label className="text-xs text-muted">
                  Ep.
                  <input
                    suppressHydrationWarning
                    type="number"
                    min={1}
                    value={customEpisode}
                    onChange={(event) => setCustomEpisode(Math.max(1, Number(event.target.value) || 1))}
                    className="mt-1 block h-11 w-20 rounded-xl border border-line bg-bg px-3 text-base text-fg"
                  />
                </label>
              </>
            ) : null}
            <button type="submit" className="h-11 rounded-full bg-fg px-5 text-sm font-semibold text-bg">
              Carregar player
            </button>
          </form>
          {idError ? <p className="mt-2 text-sm text-accent">{idError}</p> : null}
          <details className="mt-4 text-sm text-muted">
            <summary className="cursor-pointer text-fg">Ver o iframe desta sessão</summary>
            <pre className="mt-3 overflow-x-auto rounded-2xl bg-bg p-3 text-xs leading-relaxed text-fg">{snippet}</pre>
          </details>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
          <p>CineRail · catálogo EmbedMovies de filmes, séries, animes e doramas.</p>
          <p>A lista desce página a página. O player continua no iframe.</p>
        </div>
      </footer>
    </div>
  );
}
