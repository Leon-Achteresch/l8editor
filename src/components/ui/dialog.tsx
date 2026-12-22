"use client"

import { IconButton } from "@/components/interaction/IconButton";

import { EASE_OUT, OVERLAY_EXIT, SPRING_PANEL } from "@/lib/ease"
import { AnimatePresence, motion, usePresence } from "motion/react"
import * as React from "react"
import { cn } from "cn"
import { Dialog as DialogPrimitive } from "radix-ui"

import { Button } from "@/components/ui/button"
import { XIcon } from "lucide-react"

const DialogOpen = React.createContext(false)

function Dialog({
  open,
  defaultOpen = false,
  onOpenChange,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Root>) {
  const [uncontrolled, setUncontrolled] = React.useState(defaultOpen)
  const current = open ?? uncontrolled
  return (
    <DialogOpen.Provider value={current}>
      <DialogPrimitive.Root
        data-slot="dialog"
        open={current}
        onOpenChange={(next) => {
          setUncontrolled(next)
          onOpenChange?.(next)
        }}
        {...props}
      />
    </DialogOpen.Provider>
  )
}

function DialogTrigger({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  if (props.asChild) return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
  return <Button asChild variant="ghost"><DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} /></Button>
}

function DialogPortal({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Portal>) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />
}

function DialogClose({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Close>) {
  if (props.asChild) return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
  return <Button asChild variant="ghost"><DialogPrimitive.Close data-slot="dialog-close" {...props} /></Button>
}

function DialogOverlay({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay data-slot="dialog-overlay" asChild {...props}>
      <motion.div
        className={cn("fixed inset-0 isolate z-50 bg-(--l8-overlay)", className)}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, transition: { duration: 0.18, ease: EASE_OUT } }}
        exit={{ opacity: 0, transition: OVERLAY_EXIT }}
      />
    </DialogPrimitive.Overlay>
  )
}

const DIALOG_WIDTHS = {
  sm: "max-w-[460px]",
  md: "max-w-[600px]",
  lg: "max-w-[760px]",
}

function DialogContent({
  className,
  children,
  size = "sm",
  showCloseButton = true,
  onOpenAutoFocus,
  onCloseAutoFocus,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  size?: keyof typeof DIALOG_WIDTHS
  showCloseButton?: boolean
}) {
  const [present, safeToRemove] = usePresence()
  const requested = React.useContext(DialogOpen)
  const open = requested && present
  const opener = React.useRef<Element | null>(null)
  const rememberOpener = (event: Event) => {
    opener.current = document.activeElement
    onOpenAutoFocus?.(event)
  }
  const restoreOpener = (event: Event) => {
    onCloseAutoFocus?.(event)
    const target = opener.current
    if (event.defaultPrevented || !(target instanceof HTMLElement) || target === document.body || !target.isConnected) return
    event.preventDefault()
    target.focus({ preventScroll: true })
  }
  React.useEffect(() => {
    if (!present && !requested) safeToRemove?.()
  }, [present, requested, safeToRemove])
  return (
    <AnimatePresence onExitComplete={() => safeToRemove?.()}>
      {open && (
        <DialogPortal forceMount key="dialog">
          <DialogOverlay forceMount />
          <DialogPrimitive.Content data-slot="dialog-content" forceMount asChild onOpenAutoFocus={rememberOpener} onCloseAutoFocus={restoreOpener} {...props}>
            <motion.div
              className={cn(
                "fixed top-1/2 left-1/2 z-50 grid max-h-[calc(100dvh-3rem)] w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-5 overflow-y-auto rounded-xl bg-popover p-6 text-(length:--l8-type-md) text-popover-foreground shadow-(--l8-shadow-float) ring-1 ring-(--l8-line-strong) outline-none *:min-w-0",
                DIALOG_WIDTHS[size],
                className
              )}
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1, transition: { ...SPRING_PANEL, opacity: { duration: 0.16, ease: EASE_OUT } } }}
              exit={{ opacity: 0, scale: 0.98, transition: OVERLAY_EXIT }}
            >
              {children}
              {showCloseButton && (
                <DialogPrimitive.Close data-slot="dialog-close" asChild>
                  <IconButton
                    variant="ghost"
                    className="absolute top-4 right-4"
                    size="icon-sm"
                   title="Schließen" tooltip="Schließen" icon={<XIcon />} />
                </DialogPrimitive.Close>
              )}
            </motion.div>
          </DialogPrimitive.Content>
        </DialogPortal>
      )}
    </AnimatePresence>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex flex-col gap-1.5 pr-10", className)}
      {...props}
    />
  )
}

function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean
}) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "sticky -bottom-6 z-1 -mx-6 -mb-6 flex flex-wrap items-center justify-end gap-2 border-t bg-popover px-6 py-4",
        className
      )}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogPrimitive.Close asChild>
          <Button variant="outline">Schließen</Button>
        </DialogPrimitive.Close>
      )}
    </div>
  )
}

function DialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn(
        "font-heading text-(length:--l8-type-lg) leading-snug font-medium",
        className
      )}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn(
        "text-(length:--l8-type-sm) text-muted-foreground *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-foreground",
        className
      )}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
}
