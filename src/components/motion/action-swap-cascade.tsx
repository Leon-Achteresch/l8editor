"use client";

import { ActionSwapButton } from "./action-swap";
import type { ActionSwapCascadeButtonProps } from "./types/action-swap-cascade";

export function ActionSwapCascadeButton(props: ActionSwapCascadeButtonProps) {
  return <ActionSwapButton {...props} animation="cascade" />;
}
export type { ActionSwapButtonSize, ActionSwapButtonVariant, ActionSwapItem } from "./action-swap";
export { ActionSwapCascadeIcon } from "./action-swap-cascade/ActionSwapCascadeIcon";
export { ActionSwapCascadeText } from "./action-swap-cascade/ActionSwapCascadeText";
export type {
  ActionSwapCascadeButtonProps,
  ActionSwapCascadeIconProps,
  ActionSwapCascadeTextProps,
} from "./types/action-swap-cascade";
