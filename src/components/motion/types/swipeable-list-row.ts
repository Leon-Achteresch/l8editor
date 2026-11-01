import { type ReactNode } from "react";

import type {
  SwipeableListClassNames,
  SwipeableListItem,
  SwipeableListProps,
  SwipeableListValue,
} from "./swipeable-list";

export type SwipeableListRowProps = {
  item: SwipeableListItem;
  actionWidth: number;
  revealThreshold: number;
  openValue: SwipeableListValue | null;
  setOpenValue: (value: SwipeableListValue | null) => void;
  closeOnAction: boolean;
  onAction?: SwipeableListProps["onAction"];
  classNames?: SwipeableListClassNames;
  renderItem?: (item: SwipeableListItem) => ReactNode;
};
