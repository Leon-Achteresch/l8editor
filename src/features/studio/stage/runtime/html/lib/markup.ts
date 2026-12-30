const VOID_TAG = /<(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)\b([^>]*?)\s*\/?>/gi;
const BARE_AMPERSAND = /&(?!(?:[a-z][a-z0-9]*|#\d+|#x[0-9a-f]+);)/gi;
const NAMED_ENTITY = /&([a-z][a-z0-9]*);/gi;
const XML_ENTITIES = new Set(["amp", "lt", "gt", "quot", "apos"]);
const BARE_SVG = /<svg(?![^>]*\sxmlns=)/gi;
const LAZY_IMAGE = /<img(?![^>]*\sdecoding=)/gi;
const FORBIDDEN = /<(script|iframe|object|video|audio|canvas|link)\b/i;
const FACE = /@font-face\{font-family:("[^"]+");font-weight:(\d+)/g;
const decoded = new Map<string, string>();

export const FONT_STRIP = 8;

function decodeEntity(entity: string): string {
  const known = decoded.get(entity);
  if (known !== undefined) return known;
  const area = document.createElement("textarea");
  area.innerHTML = entity;
  const unknown = area.value === entity || (area.value.endsWith(";") && entity !== "&semi;");
  const text = (unknown ? entity : area.value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  decoded.set(entity, text);
  return text;
}

export function toXhtml(markup: string): string {
  const forbidden = FORBIDDEN.exec(markup);
  if (forbidden) throw new Error(`<${forbidden[1].toLowerCase()}> geht in HTML-Flächen nicht. Bewegung entsteht über die Zeit t, Videos über kit.video.`);
  return markup
    .replace(NAMED_ENTITY, (whole, name: string) => (XML_ENTITIES.has(name) ? whole : decodeEntity(whole)))
    .replace(BARE_AMPERSAND, "&amp;")
    .replace(VOID_TAG, "<$1$2/>")
    .replace(LAZY_IMAGE, '<img decoding="sync"')
    .replace(BARE_SVG, '<svg xmlns="http://www.w3.org/2000/svg"');
}

export function svgDocument(markup: string, css: string, width: number, height: number, pixelWidth: number, pixelHeight: number): { source: string; faces: number } {
  const marks = [...css.matchAll(FACE)].map(([, family, weight], index) => `<div style='position:absolute;left:${index * FONT_STRIP}px;top:0;width:${FONT_STRIP}px;height:${FONT_STRIP}px;overflow:hidden;font:${weight} ${FONT_STRIP}px/${FONT_STRIP}px ${family};color:#000'>H</div>`);
  const wide = Math.max(pixelWidth, marks.length * FONT_STRIP);
  const root = `width:${width}px;height:${height}px;transform:scale(${pixelWidth / width},${pixelHeight / height});transform-origin:0 0;position:absolute;left:0;top:0;overflow:hidden;font-family:Inter,sans-serif;line-height:1.2;-webkit-font-smoothing:antialiased`;
  const source = `<svg xmlns="http://www.w3.org/2000/svg" width="${wide}" height="${pixelHeight + FONT_STRIP}"><foreignObject width="${wide}" height="${pixelHeight + FONT_STRIP}"><div xmlns="http://www.w3.org/1999/xhtml" style="position:relative;width:${wide}px;height:${pixelHeight + FONT_STRIP}px"><style>${css}*,*::before,*::after{box-sizing:border-box}</style><div style="${root}">${markup}</div><div style="position:absolute;left:0;top:${pixelHeight}px">${marks.join("")}</div></div></foreignObject></svg>`;
  return { source, faces: marks.length };
}
