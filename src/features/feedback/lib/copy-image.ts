export async function copyImage(image: string) {
  const bytes = Uint8Array.from(atob(image), (character) => character.charCodeAt(0));
  await navigator.clipboard.write([new ClipboardItem({ "image/png": new Blob([bytes], { type: "image/png" }) })]);
}
