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
          : "h-8 w-full min-w-0 appearance-none rounded-lg border border-input bg-(--l8-well) px-2.5 py-1 text-base shadow-[inset_0_1px_0_rgb(255_255_255/0.04)] transition-[color,box-shadow,border-color] duration-(--l8-duration-fast) outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-1 aria-invalid:ring-destructive/20 md:text-sm in-data-[density=compact]:h-6 in-data-[density=compact]:py-0 in-data-[density=compact]:px-1.5 in-data-[density=compact]:text-[11px] in-data-[density=compact]:rounded-md dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
        className
      )}
      {...props}
    />
  )
}

export { Input }
