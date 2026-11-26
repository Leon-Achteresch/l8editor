import type { RecentProject } from "../types/recent-project";
import { projectFileName } from "./recent-projects";

function parentFolder(path: string) {
  return path.slice(0, Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\")) + 1);
}

export function recentProjectFolders(projects: RecentProject[]) {
  const pathsByName = new Map<string, string[]>();
  for (const { path } of projects) {
    const name = projectFileName(path).normalize("NFC").toLowerCase();
    const paths = pathsByName.get(name);
    if (paths) paths.push(path);
    else pathsByName.set(name, [path]);
  }

  const labels = new Map<string, string>();
  for (const paths of pathsByName.values()) {
    if (paths.length < 2) continue;
    const folders = paths.map(parentFolder);
    let shared = folders[0];
    // Leave at least one directory visible for every project, including a file at the root.
    while (shared && folders.some(folder => folder === shared || !folder.startsWith(shared))) {
      shared = parentFolder(shared.slice(0, -1));
    }
    paths.forEach((path, index) => labels.set(path, folders[index].slice(shared.length) || "."));
  }
  return labels;
}
