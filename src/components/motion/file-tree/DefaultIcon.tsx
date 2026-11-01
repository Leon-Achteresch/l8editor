import type { DefaultIconProps } from "@/components/motion/types/default-icon";

import { SPRING_SWAP } from "@/lib/ease";
import { File, Folder, FolderOpen } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";

export function DefaultIcon({ item, open, reduce }: DefaultIconProps) {
  if (item.type === "file") return <File className="size-4" />;
  if (reduce) {
    return open ? <FolderOpen className="size-4" /> : <Folder className="size-4" />;
  }

  return (
    <AnimatePresence initial={false} mode="popLayout">
      <motion.span
        key={open ? "open" : "closed"}
        initial={{ opacity: 0, scale: 0.75, rotate: open ? -8 : 8 }}
        animate={{ opacity: 1, scale: 1, rotate: 0 }}
        exit={{ opacity: 0, scale: 0.75, rotate: open ? 8 : -8 }}
        transition={SPRING_SWAP}
        className="absolute inset-0 grid place-items-center"
      >
        {open ? <FolderOpen className="size-4" /> : <Folder className="size-4" />}
      </motion.span>
    </AnimatePresence>
  );
}
