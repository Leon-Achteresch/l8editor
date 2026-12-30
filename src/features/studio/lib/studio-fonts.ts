const FONT_FILE = /\.(ttf|otf|woff2)$/i;

export function isFontFile(path: string) {
  return FONT_FILE.test(path);
}
