export type InlineToken =
  | { type: "text"; text: string }
  | { type: "code"; text: string }
  | { type: "strong"; children: InlineToken[] }
  | { type: "em"; children: InlineToken[] };

export type MarkdownBlock =
  | { type: "paragraph" | "heading" | "quote"; children: InlineToken[] }
  | { type: "code"; text: string }
  | { type: "list"; ordered: boolean; start: number; items: InlineToken[][] };
