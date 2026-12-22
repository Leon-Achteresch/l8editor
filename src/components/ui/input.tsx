import * as React from "react"
import { cn } from "cn"

const PLAIN_TYPES = new Set(["checkbox", "radio", "range", "color", "hidden"])

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  const plain = type !== undefined && PLAIN_TYPES.has(type)
  return (
    <input
      type={type}
      data-slot="input"
      data-studio-control={plain && type !== "range" ? undefined : "field"}
      className={cn(
        plain
          ? "disabled:cursor-not-allowed disabled:opacity-50"
          : "w-full min-w-0 file:inline-flex file:h-6 file:border-0 file:bg-transparent file:font-medium file:text-foreground disabled:pointer-events-none",
        className
      )}
      {...props}
    />
  )
}

export { Input }
