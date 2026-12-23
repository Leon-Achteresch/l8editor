const ROOT_SELECTOR = /:root(?![\w-])/g;
const STILL = "*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}";

function readRules(sheet: CSSStyleSheet) {
  try { return Array.from(sheet.cssRules); }
  catch { return []; }
}

export function captureStyles(sheets: Iterable<CSSStyleSheet> = document.styleSheets) {
  const rules = Array.from(sheets).flatMap(readRules).filter((rule) => !/^@(?:font-face|import)/.test(rule.cssText));
  return `${rules.map((rule) => rule.cssText.replace(ROOT_SELECTOR, ":is(:root,html)")).join("\n")}\n${STILL}`;
}
