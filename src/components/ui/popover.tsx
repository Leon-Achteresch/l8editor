import { useDensity } from "@/hooks/use-density";
import { Button } from "@/components/ui/button";
"use client"

import { MENU_ENTER, MENU_EXIT } from "@/lib/ease"
import { AnimatePresence, motion } from "motion/react"
import * as React from "react"
import { cn } from "cn"
import { Popover as PopoverPrimitive } from "radix-ui"

const PopoverOpen = React.createContext(false)

function Popover({
  open,
  defaultOpen = false,
  onOpenChange,
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Root>) {
  const [uncontrolled, setUncontrolled] = React.useState(defaultOpen)
  const current = open ?? uncontrolled
  return (
    <PopoverOpen.Provider value={current}>
      <PopoverPrimitive.Root
        data-slot="popover"
        open={current}
        onOpenChange={(next) => {
          setUncontrolled(next)
          onOpenChange?.(next)
        }}
        {...props}
      />
    </PopoverOpen.Provider>
  )
}

function PopoverTrigger({
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Trigger>) {
  if (props.asChild) return <PopoverPrimitive.Trigger data-slot="popover-trigger" {...props} />
  return <Button asChild variant="ghost"><PopoverPrimitive.Trigger data-slot="popover-trigger" {...props} /></Button>
}

function PopoverContent({
  className,
  align = "center",
  sideOffset = 4,
  children,
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Content>) {
  const open = React.useContext(PopoverOpen)
  const density = useDensity()
  return (
    <AnimatePresence>
      {open && (
        <PopoverPrimitive.Portal forceMount key="popover">
          <PopoverPrimitive.Content
            data-slot="popover-content"
            data-density={density}
            forceMount
            asChild
            align={align}
            sideOffset={sideOffset}
            {...props}
          >
            <motion.div
              className={cn(
                "z-50 flex max-h-(--radix-popover-content-available-height) w-72 max-w-[calc(100vw-24px)] origin-(--radix-popover-content-transform-origin) flex-col gap-3 overflow-y-auto rounded-lg bg-popover p-3 text-(length:--l8-type-sm) text-popover-foreground shadow-(--l8-shadow-float) ring-1 ring-(--l8-line-strong) outline-hidden",
                className
              )}
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1, transition: MENU_ENTER }}
              exit={{ opacity: 0, scale: 0.99, transition: MENU_EXIT }}
            >
              {children}
            </motion.div>
          </PopoverPrimitive.Content>
        </PopoverPrimitive.Portal>
      )}
    </AnimatePresence>
  )
}

function PopoverAnchor({
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Anchor>) {
  return <PopoverPrimitive.Anchor data-slot="popover-anchor" {...props} />
}

function PopoverHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="popover-header"
      className={cn("flex flex-col gap-0.5 text-sm", className)}
      {...props}
    />
  )
}

function PopoverTitle({ className, ...props }: React.ComponentProps<"h2">) {
  return (
    <div
      data-slot="popover-title"
      className={cn("font-medium", className)}
      {...props}
    />
  )
}

function PopoverDescription({
  className,
  ...props
}: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="popover-description"
      className={cn("text-muted-foreground", className)}
      {...props}
    />
  )
}

export {
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
}
