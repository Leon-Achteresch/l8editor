const VOID_TAG = /<(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)\b([^>]*?)\s*\/?>/gi;
const BARE_AMPERSAND = /&(?!(?:[a-z][a-z0-9]*|#\d+|#x[0-9a-f]+);)/gi;
const NAMED_ENTITY = /&([a-z][a-z0-9]*);/gi;
const XML_ENTITIES = new Set(["amp", "lt", "gt", "quot", "apos"]);
const ENTITIES: Record<string, string> = {
  nbsp: "\u00a0", euro: "€", copy: "©", reg: "®", trade: "™", hellip: "…", ndash: "–", mdash: "—", bdquo: "„", ldquo: "“", rdquo: "”", lsquo: "‘", rsquo: "’",
  laquo: "«", raquo: "»", times: "×", middot: "·", bull: "•", deg: "°", rarr: "→", larr: "←", uarr: "↑", darr: "↓", check: "✓", shy: "\u00ad", auml: "ä", ouml: "ö", uuml: "ü", Auml: "Ä", Ouml: "Ö", Uuml: "Ü", szlig: "ß",
};
const BARE_SVG = /<svg(?![^>]*\sxmlns=)/gi;
const LAZY_IMAGE = /<img(?![^>]*\sdecoding=)/gi;
const FORBIDDEN = /<(script|iframe|object|video|audio|canvas)\b/i;

export function toXhtml(markup: string): string {
  const forbidden = FORBIDDEN.exec(markup);
  if (forbidden) throw new Error(`<${forbidden[1].toLowerCase()}> geht in HTML-Flächen nicht. Bewegung entsteht über die Zeit t, Videos über kit.video.`);
  return markup
    .replace(NAMED_ENTITY, (whole, name: string) => (XML_ENTITIES.has(name) ? whole : (ENTITIES[name] ?? `&amp;${name};`)))
    .replace(BARE_AMPERSAND, "&amp;")
    .replace(VOID_TAG, "<$1$2/>")
    .replace(LAZY_IMAGE, '<img decoding="sync"')
    .replace(BARE_SVG, '<svg xmlns="http://www.w3.org/2000/svg"');
}

export function svgDocument(markup: string, css: string, width: number, height: number, scale: number): string {
  const root = `width:${width}px;height:${height}px;position:relative;overflow:hidden;font-family:Inter,sans-serif;line-height:1.2;-webkit-font-smoothing:antialiased`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width * scale}" height="${height * scale}" viewBox="0 0 ${width} ${height}"><foreignObject width="${width}" height="${height}"><div xmlns="http://www.w3.org/1999/xhtml" style="${root}"><style>${css}*,*::before,*::after{box-sizing:border-box}</style>${markup}</div></foreignObject></svg>`;
}
