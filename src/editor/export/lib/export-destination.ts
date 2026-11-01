import { isTauri } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";

export async function chooseExportFolder() {
  if (!isTauri())
    throw new Error(
      "Ordner bitte in der Desktop-App auswählen oder den Pfad eingeben.",
    );
  return open({
    title: "Exportordner auswählen",
    directory: true,
    multiple: false,
  });
}
