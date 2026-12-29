export const SECRET_MARK = "[Schlüssel]";
export const PATH_MARK = "[Pfad]";
export const EMAIL_MARK = "[E-Mail]";
export const QUOTE_MARK = "[…]";

const SECRETS = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  /\b(?:sk|pk|rk)[-_][A-Za-z0-9_-]{8,}/g,
  /\b(?:gh[pousr]_|github_pat_|glpat-|xox[abprs]-|hf_|npm_|AIza|ya29\.)[A-Za-z0-9_.-]{8,}/g,
  /\b(?:AKIA|ASIA)[A-Z0-9]{12,}/g,
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)?/g,
  /\b[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}\b/g,
  /\b(?=[0-9A-Fa-f]{0,31}\d)(?=\d{0,31}[A-Fa-f])[0-9A-Fa-f]{32,}\b/g,
  /(?<![A-Za-z0-9+_-])(?=[A-Za-z+_-]{0,60}\d)(?=[0-9+_-]{0,60}[A-Za-z])[A-Za-z0-9+_-]{40,}={0,2}/g,
];
const VALUE = "(?:\\\\*\"[^\"\\n]*\"|\\\\*'[^'\\n]*'|„[^“\\n]*“|[^\\s\"',;]{4,})";
const HARMLESS_WORDS = "(?!(?:falsch|abgelaufen|ungültig|richtig|leer|weg|nicht|noch|zu|wrong|invalid|expired|required|missing|not)\\b)";
const SECRET_NAME = "(?:api[-_ ]?key|passwor[dt]|passwd|passphrase|kennwort|secret|token)";
const BEARER = /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi;
const ASSIGNED = new RegExp(`(${SECRET_NAME}(?:\\\\*["'])?\\s*(?:(?:ist|lautet|heißt|is)\\s*:?|[:=]>?)\\s*)${HARMLESS_WORDS}${VALUE}`, "gi");
const NAMED_KEY = /(?<![A-Za-z])((?:key|schlüssel)["']?\s*[:=]\s*["']?)(?=[^\s"',;]{0,60}\d)[^\s"',;]{8,}/gi;
const CREDENTIALS = /(:\/\/)[^\s/@"'<>]{1,200}@/g;
const LINK_DETAILS = /\b(https?:\/\/[^\s?#"'<>)]+)[?#][^\s"'<>)]*/gi;
const EMAIL = /[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,200}\.[A-Za-z]{2,}/g;

const KNOWN_TYPES = "mp4|mov|avi|mkv|webm|m4v|mp3|wav|aac|m4a|flac|ogg|png|jpe?g|gif|webp|svg|psd|ai|exr|tiff?|bmp|heic|ttf|otf|woff2?|json|lottie|ecprojx?|csv|srt|vtt|txt|md|pdf|zip|rs|tsx?|jsx?|mjs|css|html|dll|exe|so|dylib|app|xml|edl|fcpxml|otio|cube|glb|gltf|obj";
const SEPARATOR = "[\\\\/]+";
const SEGMENT = "[^\\\\/:*?\"<>|\\r\\n]";
const FOLDERS = `(?:(?:(?!\\.(?:${KNOWN_TYPES})\\s)${SEGMENT})+${SEPARATOR})*`;
const FILE = `(?:${SEGMENT}*?(\\.(?:${KNOWN_TYPES}))(?![A-Za-z0-9])|${SEGMENT}*?\\.[A-Za-z0-9]{1,8}(?=[\\s"':,;)\\]]|$)|[^\\\\/\\s:*?"<>|)\\],;]*)`;
const FILE_LINK = /\bfile:\/*(?=\/|[A-Za-z]:)/gi;
const ACCOUNT_FOLDER = /([\\/](?:Users|home|Benutzer|Dokumente und Einstellungen)[\\/]+)(?:[^\\/:*?"<>|\r\n,;.)]|\.(?=[^\s\\/]))+/gi;
const PATHS = [
  `[\\\\/]{2,}[?.]${SEPARATOR}(?:UNC${SEPARATOR})?(?:[A-Za-z]:${SEPARATOR})?${FOLDERS}${FILE}`,
  `(?<![A-Za-z0-9])[A-Za-z]:${SEPARATOR}${FOLDERS}${FILE}`,
  `\\\\{2,}(?=[\\p{L}\\p{N}])${FOLDERS}${FILE}`,
  `(?<![\\p{L}\\p{N}:/_.-])//(?=[\\p{L}\\p{N}][\\p{L}\\p{N}._-]*/)${FOLDERS}${FILE}`,
  `(?<![\\p{L}\\p{N}/_.~\\]-])~?/(?![\\s/])(?=${SEGMENT}+/)${FOLDERS}${FILE}`,
].map((pattern) => new RegExp(pattern, "giu"));

const QUOTED_PATH = /(["'„“»`])(?:[A-Za-z]:[\\/]|\\\\|~?\/(?=[^\s/]))[^"'„“”«»`\n]*(?=["'“”«`])/g;
const KNOWN_TYPE = new RegExp(`\\.(?:${KNOWN_TYPES})$`, "i");
const FILE_TYPE = /[^.]\.[A-Za-z0-9]{1,8}$/;
const QUOTES = /(["`])(?:(?!\1)[^\n]){1,400}\1|(?<![\p{L}\p{N}])'[^'\n]{1,400}'(?![\p{L}\p{N}])|„[^“”\n]{1,400}[“”]|“[^”\n]{1,400}”|»[^«\n]{1,400}«/gu;

export function redactKeys(text: string): string {
  return SECRETS.reduce((rest, pattern) => rest.replace(pattern, SECRET_MARK), text
    .replace(BEARER, `$1 ${SECRET_MARK}`)
    .replace(ASSIGNED, `$1${SECRET_MARK}`)
    .replace(NAMED_KEY, `$1${SECRET_MARK}`)
    .replace(CREDENTIALS, "$1")
    .replace(LINK_DETAILS, "$1")
    .replace(EMAIL, EMAIL_MARK));
}

export function redactPaths(text: string): string {
  const files = new Map<string, string>();
  const marked = (path: string, type = "") => {
    const file = path.split(/[\\/]/).at(-1) ?? "";
    if (FILE_TYPE.test(file)) files.set(file, `${PATH_MARK}${type}`);
    return `${PATH_MARK}${type}`;
  };
  const paths = text
    .replace(FILE_LINK, "")
    .replace(QUOTED_PATH, (path: string, quote: string) => `${quote}${marked(path, KNOWN_TYPE.exec(path)?.[0])}`)
    .replace(ACCOUNT_FOLDER, "$1_");
  const clean = PATHS.reduce((rest, pattern) => rest.replace(pattern, (path: string, type: string | undefined) => marked(path, type)), paths);
  return [...files].sort(([a], [b]) => b.length - a.length).reduce((rest, [file, mark]) => rest.replaceAll(file, () => mark), clean);
}

export function redactSecrets(text: string): string {
  return redactPaths(redactKeys(text));
}

export function withoutQuotes(text: string): string {
  return text.replace(QUOTES, QUOTE_MARK);
}
