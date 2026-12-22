"use client";

import { SPRING_LAYOUT, SPRING_PRESS } from "@/lib/ease";
import { cn } from "@/lib/utils";
import { motion } from "motion/react";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import type { MouseEvent } from "react";
import { useState } from "react";
import { ActionSwapIcon } from "./action-swap/ActionSwapIcon";
import { ActionSwapText } from "./action-swap/ActionSwapText";
import { AnimatedButton } from "@/components/interaction/AnimatedButton";
import { AnimatedIconButton } from "@/components/interaction/AnimatedIconButton";
import type { ActionSwapButtonProps } from "./types/action-swap";

export function ActionSwapButton({
  items,
  value,
  defaultValue,
  onValueChange,
  variant = "secondary",
  size = "md",
  animation = "blur",
  iconOnly = size === "icon",
  cycle = true,
  className,
  disabled,
  onClick,
  style,
  ...rest
}: ActionSwapButtonProps) {
  const reduce = useReducedMotion();
  const [internalValue, setInternalValue] = useState(defaultValue ?? items[0]?.id);
  const currentValue = value ?? internalValue;
  const activeIndex = Math.max(
    0,
    items.findIndex((item) => item.id === currentValue),
  );
  const activeItem = items[activeIndex] ?? items[0];
  const hasIcon = items.some((item) => item.icon);
  const nextItem = cycle && items.length > 0 ? items[(activeIndex + 1) % items.length] : undefined;

  if (!activeItem) return null;

  const accessibleLabel =
    activeItem.ariaLabel ??
    (iconOnly && typeof activeItem.label === "string" ? activeItem.label : undefined);
  const layoutTransition = reduce ? { duration: 0 } : SPRING_LAYOUT;

  const buttonProps = {
    ...rest,
    disabled,
    layout: true,
    layoutDependency: activeItem.id,
    whileTap: reduce || disabled ? undefined : { scale: 0.97 },
    transition: { ...SPRING_PRESS, layout: layoutTransition },
    style: { borderRadius: 9999, ...style },
    className: cn("overflow-hidden", className),
    onClick: (event: MouseEvent<HTMLButtonElement>) => {
      onClick?.(event);
      if (event.defaultPrevented || disabled || !cycle || !nextItem) return;
      if (value === undefined) setInternalValue(nextItem.id);
      onValueChange?.(nextItem.id, nextItem);
    },
  };
  const icon = (
    <motion.span
      layout="position"
      layoutDependency={activeItem.id}
      transition={layoutTransition}
      className="inline-flex shrink-0"
    >
      <ActionSwapIcon value={activeItem.id} animation={animation} className="h-4 w-4">
        {activeItem.icon ?? null}
      </ActionSwapIcon>
    </motion.span>
  );
  const buttonVariant = variant === "primary" ? "default" : variant;

  if (iconOnly) {
    const title = accessibleLabel ?? "Action";
    return (
      <AnimatedIconButton
        {...buttonProps}
        variant={buttonVariant}
        title={title}
        tooltip={title}
        icon={icon}
      />
    );
  }

  return (
    <AnimatedButton
      {...buttonProps}
      type="button"
      variant={buttonVariant}
      size={size === "md" ? "default" : size}
      aria-label={accessibleLabel}
    >
      {hasIcon && icon}
      <motion.span
        layout="position"
        layoutDependency={activeItem.id}
        transition={layoutTransition}
        className="inline-flex min-w-0 max-w-full"
      >
        <ActionSwapText value={activeItem.id} animation={animation}>
          {activeItem.label}
        </ActionSwapText>
      </motion.span>
    </AnimatedButton>
  );
}
export { ActionSwapIcon } from "./action-swap/ActionSwapIcon";
export { ActionSwapText } from "./action-swap/ActionSwapText";
export type {
  ActionSwapAnimation,
  ActionSwapButtonProps,
  ActionSwapButtonSize,
  ActionSwapButtonVariant,
  ActionSwapIconProps,
  ActionSwapItem,
  ActionSwapTextProps,
} from "./types/action-swap";
