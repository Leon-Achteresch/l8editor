import { z } from "zod";

export const EXPRESSION_QUERY_LIMIT = 256;
const identifier = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
export const expressionHitSchema = z.object({
  comp: identifier, compName: z.string(), layer: identifier, layerName: z.string(), prop: identifier,
  path: z.string().min(1), name: z.string(), enabled: z.boolean(), excerpt: z.string(),
  line: identifier.positive().optional(), matchRange: z.tuple([identifier, identifier]).optional(),
}).refine(({ excerpt, matchRange }) => !matchRange || (matchRange[0] < matchRange[1] && matchRange[1] <= excerpt.length));
export const expressionSearchSchema = z.object({
  revision: identifier, query: z.string(), total: identifier, matches: z.array(expressionHitSchema).max(200),
}).refine((result) => result.total >= result.matches.length && new Set(result.matches.map((hit) => `${hit.comp}:${hit.layer}:${hit.prop}`)).size === result.matches.length);
