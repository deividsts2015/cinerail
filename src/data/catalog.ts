export type Kind = "movie" | "series";

export type Shelf = "trend" | "classic" | "movie" | "tv" | "anime" | "dorama";

export type Title = {
  id: string;
  tmdb: string;
  imdb: string;
  kind: Kind;
  title: string;
  original: string;
  year: number;
  rating: number;
  genres: string[];
  blurb: string;
  poster: string;
  backdrop?: string;
  embed: string;
  badge: string;
  seasonCount: number;
  popularity: number;
  voteCount: number;
};

export const INITIAL_TITLE: Title = {
  id: "tt0137523",
  tmdb: "550",
  imdb: "tt0137523",
  kind: "movie",
  title: "Clube da Luta",
  original: "Fight Club",
  year: 1999,
  rating: 8.4,
  genres: ["Drama", "Thriller"],
  blurb: "Um insone e um vendedor de sabão abrem um clube secreto.",
  poster: "https://image.tmdb.org/t/p/w500/pB8BM7pdSp6B6Ih7QZ4DrQ3PmJK.jpg",
  backdrop: "https://image.tmdb.org/t/p/w1280/hZkgoQYus5vegHoetLkCJzb17zJ.jpg",
  embed: "https://myembed.shop/filme/tt0137523",
  badge: "Filme",
  seasonCount: 0,
  popularity: 0,
  voteCount: 0,
};

export type CatalogPage = {
  items: Title[];
  page: number;
  totalPages: number;
  total: number;
};

export type ShelfSlice = {
  items: Title[];
  page: number;
  totalPages: number;
  total: number;
};

export type HomeCatalog = {
  spotlight: Title;
  shelves: Record<Shelf, ShelfSlice>;
};

export const SHELVES: { id: Shelf; label: string }[] = [
  { id: "trend", label: "Em alta" },
  { id: "classic", label: "Clássicos" },
  { id: "movie", label: "Filmes" },
  { id: "tv", label: "Séries" },
  { id: "anime", label: "Animes" },
  { id: "dorama", label: "Doramas" },
];

export function formatCount(value: number) {
  return new Intl.NumberFormat("pt-BR").format(value);
}

export function sameTitle(item: Title, id: string) {
  const wanted = id.trim().toLowerCase();
  return [item.id, item.tmdb, item.imdb].some((value) => value && value.toLowerCase() === wanted);
}
