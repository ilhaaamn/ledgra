"use client"

import { useRef, useState, type ReactNode } from "react"

const ACTION_WIDTH = 80
const REVEAL_THRESHOLD = ACTION_WIDTH / 2

export function SwipeableRow({
  children,
  action,
}: {
  children: ReactNode
  action: ReactNode
}) {
  const [offset, setOffset] = useState(0)
  const [animate, setAnimate] = useState(true)

  const startX = useRef(0)
  const startY = useRef(0)
  const startOffset = useRef(0)
  const currentOffset = useRef(0)
  const dragging = useRef(false)
  const horizontalLock = useRef(false)

  function onTouchStart(e: React.TouchEvent) {
    startX.current = e.touches[0].clientX
    startY.current = e.touches[0].clientY
    startOffset.current = currentOffset.current
    dragging.current = true
    horizontalLock.current = false
    setAnimate(false)
  }

  function onTouchMove(e: React.TouchEvent) {
    if (!dragging.current) return

    const dx = e.touches[0].clientX - startX.current
    const dy = e.touches[0].clientY - startY.current

    if (!horizontalLock.current) {
      if (Math.abs(dx) < 5 && Math.abs(dy) < 5) return
      if (Math.abs(dx) > Math.abs(dy)) {
        horizontalLock.current = true
      } else {
        dragging.current = false
        return
      }
    }

    const clamped = Math.max(-ACTION_WIDTH, Math.min(0, startOffset.current + dx))
    currentOffset.current = clamped
    setOffset(clamped)
  }

  function onTouchEnd() {
    if (!dragging.current && !horizontalLock.current) return
    dragging.current = false
    setAnimate(true)

    if (currentOffset.current < -REVEAL_THRESHOLD) {
      currentOffset.current = -ACTION_WIDTH
      setOffset(-ACTION_WIDTH)
    } else {
      currentOffset.current = 0
      setOffset(0)
    }
  }

  return (
    <div className="relative overflow-hidden rounded-xl border-2 shadow-press">
      <div className="absolute inset-y-0 right-0 flex w-20 items-stretch justify-center">
        {action}
      </div>
      <div
        className="relative touch-pan-y"
        style={{
          transform: `translateX(${offset}px)`,
          transition: animate ? "transform 0.25s ease-out" : "none",
        }}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
      >
        {children}
      </div>
    </div>
  )
}
