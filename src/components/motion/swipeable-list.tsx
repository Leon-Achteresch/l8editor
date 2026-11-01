"use client";

import { cn } from "@/lib/utils";
import { useControllableSwipeValue } from "./hooks/use-controllable-swipe-value";
import { SwipeableListRow } from "./swipeable-list/SwipeableListRow";
import type { SwipeableListProps } from "./types/swipeable-list";

export function SwipeableList({
  items,
  value,
  defaultValue = null,
  onValueChange,
  onAction,
  actionWidth = 56,
  revealThreshold = 34,
  closeOnAction = true,
  className,
  classNames,
  renderItem,
}: SwipeableListProps) {
  const [openValue, setOpenValue] = useControllableSwipeValue({
    value,
    defaultValue,
    onValueChange,
  });

  return (
    <div className={cn("flex w-full flex-col gap-2", className, classNames?.root)}>
      {items.map((item) => (
        <SwipeableListRow
          key={item.id}
          item={item}
          actionWidth={actionWidth}
          revealThreshold={revealThreshold}
          openValue={openValue}
          setOpenValue={setOpenValue}
          closeOnAction={closeOnAction}
          onAction={onAction}
          classNames={classNames}
          renderItem={renderItem}
        />
      ))}
    </div>
  );
}
export type {
  SwipeAction,
  SwipeActionTone,
  SwipeSide,
  SwipeableListClassNames,
  SwipeableListItem,
  SwipeableListProps,
  SwipeableListValue,
} from "./types/swipeable-list";
