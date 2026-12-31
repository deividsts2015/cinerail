import { createFileRoute } from "@tanstack/react-router";
import { Theater } from "@/components/theater";
import { loadTitle } from "@/lib/browse-catalog";

export const Route = createFileRoute("/filme/$id")({
  loader: ({ params }) => loadTitle({ data: { kind: "movie", id: params.id } }),
  component: FilmPage,
});

function FilmPage() {
  const title = Route.useLoaderData();
  return <Theater title={title} />;
}
