import type { ExpressionMatchPreviewProps } from "./types/expression-search";

export function ExpressionMatchPreview({ excerpt, line, matchRange }: ExpressionMatchPreviewProps) {
  if (!excerpt) return null;
  return <span className="expression-match-preview">
    {line !== undefined && <span className="expression-match-line">Zeile {line}</span>}
    <code>{matchRange ? <>
      {excerpt.slice(0, matchRange[0])}<mark>{excerpt.slice(...matchRange)}</mark>{excerpt.slice(matchRange[1])}
    </> : excerpt}</code>
  </span>;
}
