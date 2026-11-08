// Development can use a local Convex deployment without an authenticated session.
export const AUTH_ENABLED = import.meta.env.PROD || import.meta.env.VITE_REQUIRE_AUTH === "true";
