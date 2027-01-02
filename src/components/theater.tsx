import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, Play } from "lucide-react";
import type { Title } from "@/data/catalog";
import { sessionUrl, dubUrl } from "@/lib/embed";

function range(count: number) {
  return Array.from({ length: count }, (_, index) => index + 1);
}

async function watch(url: string, fallback: string) {
  try {
    const { Capacitor, registerPlugin } = await import("@capacitor/core");
    if (Capacitor.isNativePlatform()) {
      const player = registerPlugin<{ open(options: { url: string; fallback?: string }): Promise<void> }>("Player");
      await player.open({ url, fallback });
      return true;
    }
  } catch {
    // The site preview has no native player.
  }
  return false;
}

export function Theater({
  title,
  season = 1,
  episode = 1,
  onPick,
}: {
  title: Title;
  season?: number;
  episode?: number;
  onPick?: (season: number, episode: number) => void;
}) {
  const [armed, setArmed] = useState(false);
  const [audio, setAudio] = useState<"original" | "dub">("dub");
  const [episodeSpan, setEpisodeSpan] = useState(12);
  const seasons = Math.min(20, Math.max(title.seasonCount || 1, season, 1));
  const episodes = Math.min(36, Math.max(episodeSpan, episode));
  const canDub = Boolean(dubUrl(title, season, episode));
  const url = sessionUrl(
    title,
    title.kind === "series" ? season : 1,
    title.kind === "series" ? episode : 1,
    canDub ? audio : "original",
  );
  const wash = title.backdrop || title.poster;

  useEffect(() => {
    setArmed(false);
    setEpisodeSpan(12);
  }, [title.id]);

  useEffect(() => {
    document.title = `${title.title} · CineRail`;
  }, [title.title]);

  return (
    <main className="flex min-h-dvh flex-col bg-bg text-fg pb-[env(safe-area-inset-bottom)]">
      <header className="flex items-center gap-3 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
        <Link
          to="/"
          className="grid size-10 shrink-0 place-items-center rounded-full bg-surface text-fg ring-1 ring-line"
          aria-label="Voltar ao catálogo"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <div className="min-w-0">
          <p className="truncate font-display text-lg leading-tight tracking-tight sm:text-2xl">{title.title}</p>
          <p className="mt-0.5 truncate text-xs text-muted sm:text-sm">
            {[title.original !== title.title ? title.original : "", title.year || "", title.badge !== "Filme" ? title.badge : ""]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
      </header>

      <div className="relative aspect-video w-full shrink-0 bg-black">
        {armed ? (
          <iframe
            key={url}
            src={url}
            title={`Player de ${title.title}`}
            className="absolute inset-0 h-full w-full border-0"
            allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
            allowFullScreen
          />
        ) : (
          <button
            type="button"
            onClick={() => {
              const fallback = canDub && audio === "dub" ? sessionUrl(title, season, episode, "original") : "";
              void watch(url, fallback).then((opened) => {
                if (!opened) setArmed(true);
              });
            }}
            className="absolute inset-0"
          >
            {wash ? <img src={wash} alt="" className="absolute inset-0 h-full w-full object-cover" /> : null}
            <span className="absolute inset-0 bg-bg/55" />
            <span className="relative grid h-full place-items-center">
              <span className="grid size-16 place-items-center rounded-full bg-accent text-accent-ink">
                <Play className="size-7 fill-current" aria-hidden="true" />
              </span>
              <span className="sr-only">Assistir {title.title}</span>
            </span>
          </button>
        )}
      </div>

      {canDub ? (
        <div className="flex items-center gap-2 px-3 pt-3">
          <span className="text-xs font-medium text-muted">Áudio</span>
          <button
            type="button"
            onClick={() => setAudio("dub")}
            aria-pressed={audio === "dub"}
            className={`h-9 rounded-full px-3 text-xs font-semibold ${
              audio === "dub" ? "bg-accent text-accent-ink" : "bg-surface text-fg ring-1 ring-line"
            }`}
          >
            Dublado
          </button>
          <button
            type="button"
            onClick={() => setAudio("original")}
            aria-pressed={audio === "original"}
            className={`h-9 rounded-full px-3 text-xs font-semibold ${
              audio === "original" ? "bg-accent text-accent-ink" : "bg-surface text-fg ring-1 ring-line"
            }`}
          >
            Original
          </button>
        </div>
      ) : null}

      {title.kind === "series" && onPick ? (
        <div className="space-y-4 border-t border-line px-4 py-4">
          <ChipRow label="Temporada" values={range(seasons)} current={season} onPick={(value) => onPick(value, 1)} />
          <ChipRow
            label="Episódio"
            values={range(episodes)}
            current={episode}
            onPick={(value) => onPick(season, value)}
          />
          {episodes < 36 ? (
            <button
              type="button"
              onClick={() => setEpisodeSpan((value) => Math.min(36, value + 12))}
              className="h-11 rounded-full px-4 text-sm font-medium text-muted"
            >
              Mais episódios
            </button>
          ) : null}
        </div>
      ) : null}
    </main>
  );
}

function ChipRow({
  label,
  values,
  current,
  onPick,
}: {
  label: string;
  values: number[];
  current: number;
  onPick: (value: number) => void;
}) {
  return (
    <div>
      <p className="text-xs font-medium text-muted">{label}</p>
      <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto pb-1">
        {values.map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => onPick(value)}
            aria-pressed={value === current}
            className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-sm font-semibold ${
              value === current ? "bg-accent text-accent-ink" : "bg-surface text-fg ring-1 ring-line"
            }`}
          >
            {value}
          </button>
        ))}
      </div>
    </div>
  );
}
