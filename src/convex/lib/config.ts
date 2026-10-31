import { z } from "zod";

const deploymentUrlSchema = z.url().pipe(z.string().refine((value) => {
  const url = new URL(value);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  return (url.protocol === "https:" || (url.protocol === "http:" && local)) && !url.username && !url.password &&
    !url.hostname.endsWith(".convex.site") && url.pathname === "/" && !url.search && !url.hash;
}, "Expected an HTTP(S) deployment origin"));

export function readConvexConfig(value: unknown) {
  if (value === undefined || value === "") {
    return { status: "missing" } as const;
  }
  const result = deploymentUrlSchema.safeParse(value);
  if (!result.success) return { status: "invalid" } as const;
  return { status: "configured", url: result.data } as const;
}
