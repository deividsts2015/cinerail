import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Outlet, RouterProvider, createRootRoute, createRoute, createRouter } from "@tanstack/react-router";
import { createHashHistory } from "@tanstack/history";
import { CinemaHome } from "@/components/cinema-home";
import { Theater } from "@/components/theater";
import { loadHome, loadTitle } from "@/lib/browse-catalog.apk";
import "./styles.css";

if (typeof AbortSignal.timeout !== "function") {
  AbortSignal.timeout = (ms: number) => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(), ms);
    return controller.signal;
  };
}

const rootRoute = createRootRoute({
  component: () => <Outlet />,
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  loader: () => loadHome(),
  component: function Home() {
    const initial = indexRoute.useLoaderData();
    return <CinemaHome initial={initial} />;
  },
  pendingComponent: function Pending() {
    return <p className="p-6 text-sm text-muted">Abrindo o catálogo…</p>;
  },
});

const filmRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/filme/$id",
  loader: ({ params }) => loadTitle({ data: { kind: "movie", id: params.id } }),
  component: function FilmPage() {
    const title = filmRoute.useLoaderData();
    return <Theater title={title} />;
  },
});

const seriesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/serie/$id",
  validateSearch: (search: Record<string, unknown>) => ({
    t: Math.min(30, Math.max(1, Math.floor(Number(search.t) || 1))),
    e: Math.min(40, Math.max(1, Math.floor(Number(search.e) || 1))),
  }),
  loader: ({ params }) => loadTitle({ data: { kind: "series", id: params.id } }),
  component: function SeriesPage() {
    const title = seriesRoute.useLoaderData();
    const { t, e } = seriesRoute.useSearch();
    const navigate = seriesRoute.useNavigate();
    return (
      <Theater
        title={title}
        season={t}
        episode={e}
        onPick={(season, episode) => {
          void navigate({ search: { t: season, e: episode } });
        }}
      />
    );
  },
});

const routeTree = rootRoute.addChildren([indexRoute, filmRoute, seriesRoute]);
const router = createRouter({
  routeTree,
  history: createHashHistory(),
});

const root = document.getElementById("app");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>,
  );
}
