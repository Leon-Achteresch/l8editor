"use client";

import { ActionSwapIcon } from "../action-swap";
import type { ActionSwapCascadeIconProps } from "../types/action-swap-cascade";

export function ActionSwapCascadeIcon(props: ActionSwapCascadeIconProps) {
  return <ActionSwapIcon {...props} animation="cascade" />;
}
