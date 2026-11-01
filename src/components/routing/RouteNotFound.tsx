import { Link } from "@tanstack/react-router";

export function RouteNotFound() {
  return (
    <section className="container">
      <h1>Page not found</h1>
      <Link to="/">Back to home</Link>
    </section>
  );
}
