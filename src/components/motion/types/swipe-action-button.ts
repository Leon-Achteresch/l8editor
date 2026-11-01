import type { SwipeAction, SwipeSide } from "./swipeable-list";
export type SwipeActionButtonProps = {
  action: SwipeAction;
  actionWidth: number;
  side: SwipeSide;
  focusable: boolean;
  onAction: (action: SwipeAction, side: SwipeSide) => void;
  className?: string;
};
