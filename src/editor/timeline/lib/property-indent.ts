const NAME_COLUMN_OFFSET = 121;
const DEPTH_INDENT = 12;

export function propertyIndent(depth: number) {
  return NAME_COLUMN_OFFSET + depth * DEPTH_INDENT;
}
