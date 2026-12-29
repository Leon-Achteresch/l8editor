import { memo } from "react";
import { AiMarkdownInline } from "./AiMarkdownInline";
import { parseMarkdown } from "./lib/markdown";
import type { AiMarkdownProps } from "./types/ai-markdown";

export const AiMarkdown = memo(function AiMarkdown({ text }: AiMarkdownProps) {
  return <div className="ai-markdown">
    {parseMarkdown(text).map((block, index) => {
      if (block.type === "code") return <pre key={index}><code>{block.text}</code></pre>;
      if (block.type === "list") {
        const items = block.items.map((item, position) => <li key={position}><AiMarkdownInline tokens={item} /></li>);
        return block.ordered ? <ol key={index} start={block.start}>{items}</ol> : <ul key={index}>{items}</ul>;
      }
      const Tag = block.type === "heading" ? "h3" : block.type === "quote" ? "blockquote" : "p";
      return <Tag key={index}><AiMarkdownInline tokens={block.children} /></Tag>;
    })}
  </div>;
});
