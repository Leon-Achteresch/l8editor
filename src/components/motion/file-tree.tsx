import { useFileTree } from "./hooks/use-file-tree";

import { SharedLayoutBg } from "@/components/motion/shared-layout-bg";
import { Button } from "@/components/ui/button";
import { SPRING_LAYOUT, SPRING_SWAP } from "@/lib/ease";
import { cn } from "@/lib/utils";
import { ChevronRight } from "lucide-react";
import { motion } from "motion/react";

import { DefaultIcon } from "./file-tree/DefaultIcon";
import { BRANCH_DRAW, ROW_ENTER } from "./lib/file-tree";
import type { FileTreeProps } from "./types/file-tree";

export function FileTree({
  children,
  value,
  defaultValue = null,
  onValueChange,
  expandedIds,
  defaultExpandedIds = [],
  onExpandedChange,
  ariaLabel = "Files",
  indent = 18,
  className,
  classNames,
}: FileTreeProps) {
  const {
    reduce,
    setFocusedId,
    rowRefs,
    selectedId,
    expanded,
    rows,
    focusedRow,
    selectItem,
    toggleFolder,
    handleKeyDown,
  } = useFileTree({
    children,
    value,
    defaultValue,
    onValueChange,
    expandedIds,
    defaultExpandedIds,
    onExpandedChange,
  });

  return (
    <SharedLayoutBg
      role="tree"
      aria-label={ariaLabel}
      aria-multiselectable="false"
      inset={0}
      pillClassName="rounded-xl bg-muted"
      pillContainerClassName="inset-y-auto top-0 h-9"
      className={cn("min-w-0", className, classNames?.tree)}
    >
      {rows.map((row) => {
        const isFolder = row.item.type === "folder";
        const isOpen = isFolder && expanded.has(row.item.value);
        const isSelected = selectedId === row.item.value;

        return (
          <motion.div
            layout={reduce ? false : "position"}
            key={row.item.value}
            initial={reduce ? false : { opacity: 0, y: -6 }}
            animate={{
              opacity: row.item.disabled ? 0.42 : 1,
              y: 0,
              transition: reduce
                ? { duration: 0 }
                : {
                    ...ROW_ENTER,
                    delay: Math.min(row.position * 0.025, 0.1),
                  },
            }}
            transition={reduce ? { duration: 0 } : SPRING_LAYOUT}
          >
            <Button
              variant="ghost"
              ref={(node) => {
                if (node) rowRefs.current.set(row.item.value, node);
                else rowRefs.current.delete(row.item.value);
              }}
              type="button"
              role="treeitem"
              aria-level={row.depth + 1}
              aria-posinset={row.position}
              aria-setsize={row.setSize}
              aria-selected={isSelected}
              aria-expanded={isFolder ? isOpen : undefined}
              aria-disabled={row.item.disabled || undefined}
              tabIndex={focusedRow === row.item.value ? 0 : -1}
              onFocus={() => setFocusedId(row.item.value)}
              onKeyDown={(event) => handleKeyDown(event, row)}
              onClick={() => {
                if (row.item.disabled) return;
                selectItem(row.item);
                if (isFolder) toggleFolder(row.item.value);
              }}
              className={cn(
                "group/file-tree relative flex h-9 w-full items-center justify-start gap-2 overflow-hidden rounded-lg pr-2 text-left text-sm text-muted-foreground outline-none",
                "transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                "aria-disabled:cursor-not-allowed",
                isSelected && "bg-muted font-medium text-foreground",
                classNames?.item,
                row.item.className,
              )}
              style={{ paddingLeft: 8 + row.depth * indent }}
            >
              {row.depth > 0 ? (
                <motion.span
                  aria-hidden="true"
                  initial={reduce ? false : { opacity: 0, scaleY: 0 }}
                  animate={{ opacity: 1, scaleY: 1 }}
                  exit={{ opacity: 0, scaleY: 0 }}
                  transition={reduce ? { duration: 0 } : BRANCH_DRAW}
                  className="absolute top-0 bottom-0 w-px origin-top bg-border/70"
                  style={{ left: 16 + (row.depth - 1) * indent }}
                />
              ) : null}

              <motion.span
                aria-hidden="true"
                animate={{ rotate: isOpen ? 90 : 0 }}
                transition={reduce ? { duration: 0 } : SPRING_SWAP}
                className={cn(
                  "relative z-10 grid size-4 shrink-0 place-items-center",
                  !isFolder && "opacity-0",
                )}
              >
                <ChevronRight className="size-3.5" />
              </motion.span>

              <span
                aria-hidden="true"
                className={cn(
                  "relative z-10 grid size-4 shrink-0 place-items-center text-muted-foreground transition-colors group-hover/file-tree:text-foreground",
                  isFolder && isOpen && "text-foreground",
                  classNames?.icon,
                )}
              >
                {row.item.icon ?? <DefaultIcon item={row.item} open={isOpen} reduce={reduce} />}
              </span>

              <span className={cn("relative z-10 min-w-0 flex-1 truncate", classNames?.label)}>
                {row.item.name}
              </span>
            </Button>
          </motion.div>
        );
      })}
    </SharedLayoutBg>
  );
}
export { FileTreeFile } from "./file-tree/FileTreeFile";
export { FileTreeFolder } from "./file-tree/FileTreeFolder";
export type {
  FileTreeClassNames,
  FileTreeFileProps,
  FileTreeFolderProps,
  FileTreeProps,
} from "./types/file-tree";
