import { EASE_OUT } from "@/lib/ease";
import { Children, Fragment, isValidElement, type ReactNode } from "react";
import { FileTreeFile } from "../file-tree/FileTreeFile";
import { FileTreeFolder } from "../file-tree/FileTreeFolder";
import type {
  FileTreeFileProps,
  FileTreeFolderProps,
  FileTreeItem,
  FlatFileTreeItem,
} from "../types/file-tree";

export const ROW_ENTER = { duration: 0.22, ease: EASE_OUT } as const;

export const BRANCH_DRAW = { duration: 0.3, ease: EASE_OUT } as const;

export function flattenItems(
  items: FileTreeItem[],
  expanded: ReadonlySet<string>,
  depth = 0,
  parentId: string | null = null,
): FlatFileTreeItem[] {
  return items.flatMap((item, index) => {
    const row = {
      item,
      depth,
      parentId,
      position: index + 1,
      setSize: items.length,
    };

    if (item.type !== "folder" || !expanded.has(item.value) || !item.children?.length) {
      return [row];
    }

    return [row, ...flattenItems(item.children, expanded, depth + 1, item.value)];
  });
}

export function itemsFromChildren(children: ReactNode): FileTreeItem[] {
  const items: FileTreeItem[] = [];

  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;

    if (child.type === Fragment) {
      const props = child.props as { children?: ReactNode };
      items.push(...itemsFromChildren(props.children));
      return;
    }

    if (child.type === FileTreeFolder) {
      const props = child.props as FileTreeFolderProps;
      items.push({
        value: props.value,
        name: props.name,
        type: "folder",
        icon: props.icon,
        disabled: props.disabled,
        className: props.className,
        children: itemsFromChildren(props.children),
      });
      return;
    }

    if (child.type === FileTreeFile) {
      const props = child.props as FileTreeFileProps;
      items.push({
        value: props.value,
        name: props.name,
        type: "file",
        icon: props.icon,
        disabled: props.disabled,
        className: props.className,
      });
    }
  });

  return items;
}
