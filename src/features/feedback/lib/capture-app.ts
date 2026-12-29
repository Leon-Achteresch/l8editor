import { privateCopy } from "./capture-document";
import { captureStyles } from "./capture-styles";

const MAX_WIDTH = 1_920;
const FAILED = "Das Bild der App ließ sich nicht erstellen.";

function picture(width: number, height: number, redact: (text: string) => string) {
  const copy = privateCopy(document.documentElement, redact);
  const style = document.createElement("style");
  style.textContent = captureStyles();
  (copy.querySelector("head") ?? copy).append(style);
  copy.setAttribute("style", `${copy.getAttribute("style") ?? ""};display:block;width:${width}px;height:${height}px;overflow:hidden`);
  const page = new XMLSerializer().serializeToString(copy);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><foreignObject width="${width}" height="${height}">${page}</foreignObject></svg>`;
}

function load(source: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(FAILED));
    image.src = source;
  });
}

export async function captureApp(redact: (text: string) => string): Promise<string> {
  const { innerWidth: width, innerHeight: height, devicePixelRatio } = window;
  const image = await load(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(picture(width, height, redact))}`);
  const scale = Math.min(devicePixelRatio, MAX_WIDTH / width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error(FAILED);
  context.scale(scale, scale);
  context.drawImage(image, 0, 0);
  return canvas.toDataURL("image/png").split(",")[1];
}
