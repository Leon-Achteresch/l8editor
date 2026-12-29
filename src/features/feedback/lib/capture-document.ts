const HIDDEN = "script, link, style, noscript, iframe, object, [data-sonner-toaster]";
const EMPTIED = ".ai-chat";
const PICTURES = "canvas, img, video, picture, svg image";
const PLACEHOLDER = "background:repeating-linear-gradient(45deg,#8884 0 6px,#8882 6px 12px)";
const PLAIN_VALUE = /^[\d\s.,:;%°×x+/-]*\p{L}{0,3}$/u;
const INVALID_XML = /[^\t\n\r\u{20}-\u{D7FF}\u{E000}-\u{FFFD}\u{10000}-\u{10FFFF}]/gu;
const STYLE_URL = /url\((?:"[^"]*"|'[^']*'|[^)]*)\)/gi;
const MASKED_VALUE = "…";

function fieldValue(value: string) {
  return PLAIN_VALUE.test(value) ? value : MASKED_VALUE;
}

function copyField(original: Element, copy: Element) {
  if (original instanceof HTMLTextAreaElement) copy.textContent = fieldValue(original.value);
  if (original instanceof HTMLInputElement) {
    copy.setAttribute("value", fieldValue(original.value));
    copy.setAttribute("placeholder", "");
  }
}

function copyScroll(original: Element, copy: Element) {
  const { scrollLeft, scrollTop } = original;
  if (!scrollLeft && !scrollTop) return;
  for (const child of copy.children) {
    if (child instanceof HTMLElement || child instanceof SVGElement) child.style.translate = `${-scrollLeft}px ${-scrollTop}px`;
  }
}

function hidePicture(original: Element, copy: Element) {
  const { width, height } = original.getBoundingClientRect();
  const block = document.createElement("div");
  block.className = copy.getAttribute("class") ?? "";
  block.setAttribute("style", `${copy.getAttribute("style") ?? ""};display:block;width:${width}px;height:${height}px;${PLACEHOLDER}`);
  copy.replaceWith(block);
}

function redactTexts(root: Element, redact: (text: string) => string) {
  const texts = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) texts.currentNode.nodeValue = redact(texts.currentNode.nodeValue ?? "").replace(INVALID_XML, "");
}

function cleanAttributes(element: Element) {
  for (const { name, value } of Array.from(element.attributes)) {
    const clean = (name === "style" ? value.replace(STYLE_URL, "none") : value).replace(INVALID_XML, "");
    if (clean !== value) element.setAttribute(name, clean);
  }
}

export function privateCopy(source: Element, redact: (text: string) => string) {
  const copy = source.cloneNode(true);
  if (!(copy instanceof Element)) throw new Error("Die Oberfläche ließ sich nicht kopieren.");
  const originals = [source, ...source.querySelectorAll("*")];
  const copies = [copy, ...copy.querySelectorAll("*")];
  originals.forEach((original, index) => {
    const twin = copies[index];
    copyField(original, twin);
    copyScroll(original, twin);
  });
  originals.forEach((original, index) => { if (original.matches(PICTURES)) hidePicture(original, copies[index]); });
  copy.querySelectorAll(HIDDEN).forEach((element) => element.remove());
  copy.querySelectorAll(EMPTIED).forEach((element) => element.replaceChildren());
  redactTexts(copy, redact);
  copy.querySelectorAll("*").forEach(cleanAttributes);
  return copy;
}
