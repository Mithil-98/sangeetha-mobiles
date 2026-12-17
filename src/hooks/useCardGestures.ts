import { useRef, useState } from 'react'
import type { MouseEvent, PointerEvent } from 'react'
import { useReducedMotion } from 'motion/react'

const SWIPE_DISTANCE = 80
const LONG_PRESS_MS = 550
const MOVE_TOLERANCE = 10

interface CardGestures {
  onSwipeRight: () => void
  onSwipeLeft: () => void
  onLongPress: () => void
}

/**
 * Thumb gestures for a search result card on touch screens: swipe right,
 * swipe left and long-press. Every gesture also has a button, and they are
 * off for mouse users and for people who prefer reduced motion.
 * touch-action: pan-y keeps vertical scrolling working.
 */
export function useCardGestures({ onSwipeRight, onSwipeLeft, onLongPress }: CardGestures) {
  const reduceMotion = useReducedMotion()
  const [offset, setOffset] = useState(0)
  const start = useRef<{ x: number; y: number; id: number } | null>(null)
  const timer = useRef<number | null>(null)
  const swiping = useRef(false)
  const handled = useRef(false)

  const stopTimer = () => {
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
  }

  const reset = () => {
    stopTimer()
    start.current = null
    swiping.current = false
    setOffset(0)
  }

  if (reduceMotion) return { enabled: false, offset: 0, handlers: {} }

  const handlers = {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (event.pointerType === 'mouse' || !event.isPrimary) return
      handled.current = false
      start.current = { x: event.clientX, y: event.clientY, id: event.pointerId }
      timer.current = window.setTimeout(() => {
        handled.current = true
        start.current = null
        onLongPress()
      }, LONG_PRESS_MS)
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      const from = start.current
      if (!from || from.id !== event.pointerId) return
      const dx = event.clientX - from.x
      const dy = event.clientY - from.y
      if (Math.abs(dx) > MOVE_TOLERANCE || Math.abs(dy) > MOVE_TOLERANCE) stopTimer()
      if (!swiping.current && Math.abs(dx) > MOVE_TOLERANCE && Math.abs(dx) > Math.abs(dy) * 1.5) {
        swiping.current = true
      }
      if (swiping.current) setOffset(Math.max(-140, Math.min(140, dx)))
    },
    onPointerUp: (event: PointerEvent<HTMLElement>) => {
      const from = start.current
      if (from && swiping.current) {
        const dx = event.clientX - from.x
        if (dx >= SWIPE_DISTANCE) {
          handled.current = true
          onSwipeRight()
        } else if (dx <= -SWIPE_DISTANCE) {
          handled.current = true
          onSwipeLeft()
        }
      }
      reset()
    },
    onPointerCancel: reset,
    // A swipe or long-press must not also open the phone's page.
    onClickCapture: (event: MouseEvent<HTMLElement>) => {
      if (handled.current) {
        event.preventDefault()
        event.stopPropagation()
        handled.current = false
      }
    },
    onContextMenu: (event: MouseEvent<HTMLElement>) => {
      if (handled.current || timer.current !== null) event.preventDefault()
    },
  }
  return { enabled: true, offset, handlers }
}
