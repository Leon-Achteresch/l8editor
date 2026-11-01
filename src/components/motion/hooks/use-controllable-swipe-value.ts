"use client";

import { useCallback, useState } from "react";
import type { SwipeableListProps, SwipeableListValue } from "../types/swipeable-list";

export function useControllableSwipeValue({
  value,
  defaultValue,
  onValueChange,
}: Pick<SwipeableListProps, "value" | "defaultValue" | "onValueChange">) {
  const [internalValue, setInternalValue] = useState(defaultValue ?? null);
  const isControlled = value !== undefined;
  const currentValue = value ?? internalValue;

  const setValue = useCallback(
    (next: SwipeableListValue | null) => {
      if (!isControlled) {
        setInternalValue(next);
      }

      onValueChange?.(next);
    },
    [isControlled, onValueChange],
  );

  return [currentValue, setValue] as const;
}
