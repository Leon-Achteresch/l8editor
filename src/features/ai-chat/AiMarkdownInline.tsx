import { Fragment } from "react";
import type { AiMarkdownInlineProps } from "./types/ai-markdown-inline";

export function AiMarkdownInline({ tokens }: AiMarkdownInlineProps) {
  return tokens.map((token, index) => {
    if (token.type === "text") return <Fragment key={index}>{token.text}</Fragment>;
    if (token.type === "code") return <code key={index}>{token.text}</code>;
    const Tag = token.type;
    return <Tag key={index}><AiMarkdownInline tokens={token.children} /></Tag>;
  });
}
