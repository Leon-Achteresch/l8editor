import * as React from "react"
import { cn } from "cn"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        type === "checkbox" || type === "radio" || type === "range" || type === "color" || type === "hidden"
          ? "disabled:cursor-not-allowed disabled:opacity-50"
          : "h-8 w-full min-w-0 appearance-none rounded-md border border-(--l8-field-line) bg-(--l8-field) px-2.5 py-1 text-base transition-[color,box-shadow,border-color] duration-(--l8-duration-fast) outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-(--l8-ink-faint) hover:border-(--l8-field-line-hover) focus-visible:border-(--l8-focus) focus-visible:ring-3 focus-visible:ring-(--l8-focus-ring) disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-1 aria-invalid:ring-destructive/20 md:text-sm in-data-[density=compact]:h-6 in-data-[density=compact]:py-0 in-data-[density=compact]:px-1.5 in-data-[density=compact]:text-[11px] in-data-[density=compact]:rounded-md dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
        className
      )}
      {...props}
    />
  )
}

export { Input }
