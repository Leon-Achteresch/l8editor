import type { ImageBlock } from "@/features/ai-chat/types/ai-chat";

const MAX_SIDE = 1_568;
const QUALITY = 0.9;
const MEDIA_TYPE = "image/jpeg";

export function imageFiles(data: DataTransfer) {
  return [...data.items].flatMap((item) => {
    const file = item.kind === "file" && item.type.startsWith("image/") ? item.getAsFile() : null;
    return file ? [file] : [];
  });
}

export async function imageBlock(file: Blob): Promise<ImageBlock> {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const pen = canvas.getContext("2d");
    if (!pen) throw new Error("Das Bild konnte nicht gelesen werden.");
    pen.fillStyle = "white";
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return { type: "image", media_type: MEDIA_TYPE, data: canvas.toDataURL(MEDIA_TYPE, QUALITY).split(",")[1] };
  } finally { bitmap.close(); }
}
