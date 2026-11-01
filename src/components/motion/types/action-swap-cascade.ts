import {
  type ActionSwapButtonProps,
  type ActionSwapIconProps,
  type ActionSwapTextProps,
} from "../action-swap";

export type ActionSwapCascadeButtonProps = Omit<ActionSwapButtonProps, "animation">;

export type ActionSwapCascadeTextProps = Omit<ActionSwapTextProps, "animation">;

export type ActionSwapCascadeIconProps = Omit<ActionSwapIconProps, "animation">;
