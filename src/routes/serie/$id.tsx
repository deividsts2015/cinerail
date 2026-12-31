import { createFileRoute } from "@tanstack/react-router";
import { Theater } from "@/components/theater";
import { loadTitle } from "@/lib/browse-catalog";

export const Route = createFileRoute("/serie/$id")({
  validateSearch: (search: Record<string, unknown>) => ({
    t: Math.min(30, Math.max(1, Math.floor(Number(search.t) || 1))),
    e: Math.min(40, Math.max(1, Math.floor(Number(search.e) || 1))),
  }),
  loader: ({ params }) => loadTitle({ data: { kind: "series", id: params.id } }),
  component: SeriesPage,
});

function SeriesPage() {
  const title = Route.useLoaderData();
  const { t, e } = Route.useSearch();
  const navigate = Route.useNavigate();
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
}
