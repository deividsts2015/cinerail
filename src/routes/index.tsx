import { createFileRoute } from "@tanstack/react-router";
import { CinemaHome } from "@/components/cinema-home";

export const Route = createFileRoute("/")({
  component: Home,
});

function Home() {
  return <CinemaHome />;
}
