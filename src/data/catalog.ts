export type Kind = "movie" | "series";

export type Shelf = "movie" | "tv" | "anime" | "dorama";

export type Title = {
  id: string;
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
};

export const INITIAL_TITLE: Title = {
  id: "550",
  kind: "movie",
  title: "Clube da Luta",
  original: "Fight Club",
  year: 1999,
  rating: 8.4,
  genres: ["Drama", "Thriller"],
  blurb:
    "Um insone e um vendedor de sabão abrem um clube secreto. A sessão da casa começa neste título — o exemplo TMDB 550 da EmbedMovies.",
  poster: "https://image.tmdb.org/t/p/w500/pB8BM7pdSp6B6Ih7QZ4DrQ3PmJK.jpg",
  backdrop: "https://image.tmdb.org/t/p/w1280/hZkgoQYus5vegHoetLkCJzb17zJ.jpg",
  embed: "https://myembed.biz/filme/550",
  badge: "Filme",
};

export type CatalogPage = {
  items: Title[];
  page: number;
  totalPages: number;
  total: number;
};

export const SHELVES: { id: Shelf; label: string }[] = [
  { id: "movie", label: "Filmes" },
  { id: "tv", label: "Séries" },
  { id: "anime", label: "Animes" },
  { id: "dorama", label: "Doramas" },
];
