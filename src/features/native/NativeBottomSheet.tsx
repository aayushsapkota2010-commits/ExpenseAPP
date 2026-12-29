import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { X } from 'lucide-react'

interface NativeBottomSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  children: ReactNode
  footer?: ReactNode
}

export function NativeBottomSheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
}: NativeBottomSheetProps) {
  const [dragY, setDragY] = useState(0)
  const startY = useRef<number | null>(null)

  const onPointerDown = (event: React.PointerEvent) => {
    startY.current = event.clientY
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  const onPointerMove = (event: React.PointerEvent) => {
    if (startY.current === null) return
    setDragY(Math.max(0, event.clientY - startY.current))
  }
  const onPointerUp = () => {
    if (startY.current === null) return
    startY.current = null
    if (dragY > 90) onOpenChange(false)
    setDragY(0)
  }

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="nat-sheet-overlay" />
        <DialogPrimitive.Content
          className="nat-sheet"
          style={dragY ? { transform: `translateY(${dragY}px)`, transition: 'none' } : undefined}
        >
          <div
            className="nat-sheet-grabber"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          />
          <div className="nat-sheet-head">
            <div className="min-w-0">
              <DialogPrimitive.Title className="nat-h2">{title}</DialogPrimitive.Title>
              {description ? (
                <DialogPrimitive.Description className="nat-muted">{description}</DialogPrimitive.Description>
              ) : (
                <DialogPrimitive.Description className="sr-only">{title}</DialogPrimitive.Description>
              )}
            </div>
            <DialogPrimitive.Close
              aria-label="Close"
              className="nat-icon-btn"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </DialogPrimitive.Close>
          </div>
          <div className="nat-sheet-body">{children}</div>
          {footer && <div className="nat-sheet-footer">{footer}</div>}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
