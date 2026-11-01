"use client";

import { ActionSwapText } from "../action-swap";
import type { ActionSwapCascadeTextProps } from "../types/action-swap-cascade";

export function ActionSwapCascadeText(props: ActionSwapCascadeTextProps) {
  return <ActionSwapText {...props} animation="cascade" />;
}
