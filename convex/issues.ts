import { ConvexError, v } from "convex/values";
import { z } from "zod";
import { action } from "./_generated/server";
import { requireMember } from "./lib/member_access";

const MAX_TITLE = 200;
const MAX_BODY = 60_000;
const LABELS = { bug: "bug", idea: "enhancement" } as const;

const issueResponseSchema = z.object({ number: z.number(), html_url: z.string().url() });

function defuseMentions(text: string) {
  return text.replace(/(^|[^\w`])@(?=[\w-])/g, "$1@​");
}

export const create = action({
  args: { title: v.string(), body: v.string(), kind: v.union(v.literal("bug"), v.literal("idea")) },
  handler: async (ctx, { title, body, kind }) => {
    const identity = await requireMember(ctx);
    const cleanTitle = title.trim();
    const cleanBody = body.trim();
    if (!cleanTitle || !cleanBody) throw new ConvexError("Titel und Beschreibung sind erforderlich.");
    if (cleanTitle.length > MAX_TITLE || cleanBody.length > MAX_BODY) throw new ConvexError("Issue ist zu lang.");
    const repository = z.string().regex(/^[\w.-]+\/[\w.-]+$/).safeParse(process.env.DESKTOP_GITHUB_REPOSITORY);
    const token = process.env.ISSUES_GITHUB_TOKEN;
    if (!repository.success || !token) throw new ConvexError("Issues sind auf dem Server nicht eingerichtet.");
    const reporter = identity.name ?? identity.email ?? "unbekannt";
    const response = await fetch(`https://api.github.com/repos/${repository.data}/issues`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "L8Editor-Issues" },
      body: JSON.stringify({
        title: defuseMentions(cleanTitle),
        body: `${defuseMentions(cleanBody)}\n\n---\n_Über den KI-Chat gemeldet von ${defuseMentions(reporter)}_`,
        labels: [LABELS[kind]],
      }),
    });
    if (!response.ok) {
      console.error("GitHub issue creation failed", response.status);
      throw new ConvexError("GitHub hat das Issue abgelehnt. Bitte später erneut versuchen.");
    }
    const issue = issueResponseSchema.parse(await response.json());
    return { number: issue.number, url: issue.html_url };
  },
});
