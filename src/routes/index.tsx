import { createFileRoute } from "@tanstack/react-router";
import { CinemaHome } from "@/components/cinema-home";
import { loadHome } from "@/lib/browse-catalog";

export const Route = createFileRoute("/")({
  loader: () => loadHome(),
  component: Home,
});

function Home() {
  const initial = Route.useLoaderData();
  return <CinemaHome initial={initial} />;
}
