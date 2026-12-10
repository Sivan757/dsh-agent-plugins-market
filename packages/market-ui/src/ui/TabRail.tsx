/**
 * The market tab row.
 *
 * One horizontal rail of tabs with the host's own chip look: the selected tab carries a
 * raised background, nothing else does. When the tabs are wider than the row, two inline
 * buttons step the row one tab at a time and the clipped edge fades out.
 *
 * Reordering is a long press followed by a drag, for a mouse and a finger alike: a press
 * that moves first is a scroll or a click that wobbled, and neither should sort anything.
 * @module client/ui/TabRail
 */
import { createElement as h, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { IconChevronLeftOutlineMedium, IconChevronRightOutlineMedium } from '@deepseek-ai/dsh-client-ui-primitives'
import css from './tab-rail.module.css'

/** One tab: its wire value, its rendered label, and the ids the ARIA wiring needs. */
export interface TabRailItem<T extends string> {
  value: T
  /** Rendered label. A string, so the row can compare and lay it out. */
  text: string
  id: string
  panelId: string
}

export interface TabRailProps<T extends string> {
  value: T
  onChange: (value: T) => void
  /** Localized accessible name of the tab list. */
  label: string
  /** Localized name of the button that steps back one tab. */
  stepPreviousLabel: string
  /** Localized name of the button that steps forward one tab. */
  stepNextLabel: string
  /** Tabs, in their stored order. */
  items: readonly TabRailItem<T>[]
  /** Commit a move between two positions. */
  onReorder?: (from: number, to: number) => void
}

/** A press shorter than this is a click, so a slightly shaky tap still selects. */
const DRAG_THRESHOLD_PX = 4
/**
 * How long a press must be held before it drags.
 *
 * Sorting is a deliberate act. A press that moves before the hold is spent scrolling the
 * rail, or is a click that wobbled; either way it must not reorder anything, and a mouse
 * held for the same time reads as the same intent as a finger.
 */
const DRAG_HOLD_MS = 280

/**
 * One horizontal tab rail with long-press reordering.
 * @param props - the row's tabs and the callback that persists a move.
 * @returns the rail, with a step button on each side that can scroll.
 */
export function TabRail<T extends string>({ value, onChange, label, stepPreviousLabel, stepNextLabel, items, onReorder }: TabRailProps<T>): ReactNode {
  const railRef = useRef<HTMLDivElement | null>(null)
  const [drag, setDrag] = useState<{ from: number; to: number; dx: number } | undefined>(undefined)
  const press = useRef<
    | {
        index: number
        x: number
        pointerType: string
        started: boolean
        timer?: ReturnType<typeof setTimeout>
        bounds: number[]
        startScrollLeft: number
      }
    | undefined
  >(undefined)
  const [holding, setHolding] = useState<number | undefined>(undefined)
  const swallowClick = useRef(false)
  const [edges, setEdges] = useState({ left: false, right: false })
  const [focused, setFocused] = useState<number>(() =>
    Math.max(
      0,
      items.findIndex(item => item.value === value)
    )
  )
  const layoutKey = items.map(item => item.value).join('|')
  /**
   * The dissolve at a clipped edge, as a mask over the row itself.
   *
   * A mask is the only version that needs no colour: the tabs fade into whatever
   * surface the panel sits on, in either theme, so the band cannot read as a
   * stray strip of the wrong background.
   */
  const edgeMask =
    edges.left && edges.right
      ? 'linear-gradient(to right, transparent 0, #000 40px, #000 calc(100% - 40px), transparent 100%)'
      : edges.left
        ? 'linear-gradient(to right, transparent 0, #000 40px)'
        : edges.right
          ? 'linear-gradient(to right, #000 calc(100% - 40px), transparent 100%)'
          : undefined

  useEffect(() => {
    const index = items.findIndex(item => item.value === value)
    if (index >= 0) setFocused(index)
  }, [value, layoutKey])

  /**
   * Bring the selected tab into the row's own view.
   *
   * A click or an arrow key moves focus, and the browser scrolls the row by
   * itself, so this only matters when the selection changes without focus: the
   * panel reopening on the tab it closed with, a restored workspace, an Alt+arrow
   * move. Without it the active section's label stayed clipped behind the fade
   * while the row sat at its start.
   */
  useEffect(() => {
    const rail = railRef.current
    if (rail === null) return
    const index = items.findIndex(item => item.value === value)
    const tab = rail.querySelectorAll<HTMLElement>('[role="tab"]')[index]
    if (tab === undefined) return
    const left = tab.offsetLeft
    const right = left + tab.offsetWidth
    const visibleLeft = rail.scrollLeft
    const visibleRight = visibleLeft + rail.clientWidth
    // 8px of air so the chip's rounded frame is not flush against the fade.
    if (left < visibleLeft) rail.scrollTo({ left: Math.max(0, left - 8), behavior: 'smooth' })
    else if (right > visibleRight) rail.scrollTo({ left: right - rail.clientWidth + 8, behavior: 'smooth' })
  }, [value, layoutKey, items])

  /** Which sides still hide content, and so which buttons and fades apply. */
  const measureEdges = useCallback(() => {
    const rail = railRef.current
    if (rail === null) return
    const left = rail.scrollLeft > 1
    const right = rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 1
    setEdges(current => (current.left === left && current.right === right ? current : { left, right }))
  }, [])

  useLayoutEffect(() => {
    measureEdges()
    const rail = railRef.current
    // A dialog that mounts its content while the layout is still settling reports
    // a row that fits, and the observer's callback can run in that same frame
    // before the scroll width is final. Measure once after the frame and once the
    // fonts are in, so the affordance matches the row the reader sees.
    let alive = true
    const remeasure = (): void => {
      if (alive) measureEdges()
    }
    const frame = requestAnimationFrame(remeasure)
    void document.fonts?.ready.then(remeasure)
    const observer =
      typeof ResizeObserver === 'undefined' || rail === null
        ? undefined
        : new ResizeObserver(() => {
            remeasure()
            requestAnimationFrame(remeasure)
          })
    if (rail !== null) observer?.observe(rail)
    window.addEventListener('resize', measureEdges)
    return () => {
      alive = false
      cancelAnimationFrame(frame)
      observer?.disconnect()
      window.removeEventListener('resize', measureEdges)
    }
  }, [layoutKey, measureEdges])

  /**
   * Step the row by exactly one tab.
   *
   * A viewport-sized jump loses the reader's place: after one click they cannot tell which
   * tab they landed on. One tab width keeps the movement countable, and the width is read
   * from the first tab rather than assumed.
   */
  const step = (direction: -1 | 1): void => {
    const rail = railRef.current
    if (rail === null) return
    const first = rail.querySelector<HTMLElement>('[role="tab"]')
    const width = first === null ? 0 : first.offsetWidth + 1
    rail.scrollBy({ left: direction * Math.max(width, 24), behavior: 'smooth' })
  }

  /** Map the wheel to the row's own axis while it can scroll that way. */
  const onWheel = (event: { deltaX: number; deltaY: number; preventDefault: () => void }): void => {
    const rail = railRef.current
    if (rail === null || rail.scrollWidth - rail.clientWidth <= 1) return
    const delta = event.deltaX !== 0 ? event.deltaX : event.deltaY
    if (delta === 0) return
    event.preventDefault()
    rail.scrollBy({ left: delta, behavior: 'auto' })
  }

  /** Capture resting slot boundaries between adjacent tabs before any drag transform shifts them. */
  const measureTabBounds = useCallback((): number[] => {
    const rail = railRef.current
    if (rail === null) return []
    const boxes = [...rail.querySelectorAll<HTMLElement>('[role="tab"]')].map(tab => tab.getBoundingClientRect())
    const bounds: number[] = []
    for (let i = 0; i < boxes.length - 1; i++) {
      const current = boxes[i]
      const next = boxes[i + 1]
      if (current !== undefined && next !== undefined) bounds.push((current.right + next.left) / 2)
    }
    return bounds
  }, [])

  /** The resting tab slot the pointer sits over, immune to the dragged tab's own transform. */
  const indexAt = useCallback((bounds: readonly number[], startScrollLeft: number, x: number): number => {
    const scrollDelta = (railRef.current?.scrollLeft ?? startScrollLeft) - startScrollLeft
    const adjustedX = x + scrollDelta
    for (let i = 0; i < bounds.length; i++) {
      const boundary = bounds[i]
      if (boundary !== undefined && adjustedX < boundary) return i
    }
    return bounds.length
  }, [])

  const finish = useCallback(() => {
    if (press.current?.timer !== undefined) clearTimeout(press.current.timer)
    setHolding(undefined)
    press.current = undefined
    setDrag(current => {
      if (current === undefined) return undefined
      if (current.from !== current.to && onReorder !== undefined) {
        const { from, to } = current
        queueMicrotask(() => onReorder(from, to))
      }
      return undefined
    })
  }, [onReorder])

  useEffect(() => {
    if (onReorder === undefined) return
    const move = (event: PointerEvent): void => {
      const pending = press.current
      if (pending === undefined) return
      if (!pending.started) {
        if (Math.abs(event.clientX - pending.x) < DRAG_THRESHOLD_PX) return
        if (pending.timer !== undefined) clearTimeout(pending.timer)
        if (pending.pointerType === 'touch') {
          // Moved before the hold: this press belongs to touch scrolling, not sorting.
          setHolding(undefined)
          press.current = undefined
          return
        }
        pending.started = true
      }
      setDrag({
        from: pending.index,
        to: indexAt(pending.bounds, pending.startScrollLeft, event.clientX),
        dx: event.clientX - pending.x
      })
    }
    const up = (): void => {
      const pending = press.current
      if (pending === undefined) return
      if (pending.started) {
        swallowClick.current = true
        setTimeout(() => {
          swallowClick.current = false
        }, 0)
        finish()
        return
      }
      if (pending.timer !== undefined) clearTimeout(pending.timer)
      setHolding(undefined)
      press.current = undefined
    }
    // A release outside the page never reaches us: the window loses focus instead, which
    // is the last chance to put the tab down. Without this the row can stay mid-drag.
    const abandon = (): void => {
      if (press.current !== undefined) finish()
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    window.addEventListener('blur', abandon)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      window.removeEventListener('blur', abandon)
    }
  }, [finish, indexAt, onReorder])

  /**
   * Arrow keys move selection and focus together; Home and End jump; Alt with an
   * arrow moves the tab itself.
   *
   * Reordering by pointer alone left the one action this row offers unreachable
   * from the keyboard, and the workspace row beside it already had the Alt+arrow
   * pair. Both surfaces share this component, so both get the same keys.
   */
  const onKeyDown = (event: { key: string; altKey?: boolean; preventDefault: () => void }): void => {
    if (event.altKey === true && onReorder !== undefined && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
      const to = event.key === 'ArrowRight' ? focused + 1 : focused - 1
      if (to < 0 || to >= items.length) return
      event.preventDefault()
      setFocused(to)
      onReorder(focused, to)
      // The row re-renders in the new order; focus follows the moved tab so a
      // second Alt+arrow continues from where the reader left it.
      requestAnimationFrame(() => {
        railRef.current?.querySelectorAll<HTMLElement>('[role="tab"]')[to]?.focus()
      })
      return
    }
    const last = items.length - 1
    const next =
      event.key === 'ArrowRight' ? Math.min(last, focused + 1) : event.key === 'ArrowLeft' ? Math.max(0, focused - 1) : event.key === 'Home' ? 0 : event.key === 'End' ? last : -1
    if (next < 0) return
    event.preventDefault()
    setFocused(next)
    railRef.current?.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus()
    const item = items[next]
    if (item !== undefined) onChange(item.value)
  }

  return h(
    'div',
    { className: css.wrap },
    h(
      'div',
      {
        ref: railRef,
        className: css.rail,
        role: 'tablist',
        'aria-label': label,
        onKeyDown,
        onWheel,
        onScroll: measureEdges,
        style: edgeMask === undefined ? undefined : { maskImage: edgeMask, WebkitMaskImage: edgeMask }
      },
      items.map((item, index) => {
        const selected = item.value === value
        const dragging = drag !== undefined && drag.from === index
        const landing = drag !== undefined && drag.from !== index && drag.to === index
        return h(
          'button',
          {
            key: item.value,
            id: item.id,
            type: 'button',
            role: 'tab',
            'aria-selected': selected,
            'aria-controls': item.panelId,
            'data-value': item.value,
            tabIndex: index === focused ? 0 : -1,
            // Pressing draws the hold ring; once the hold is spent the tab lifts and follows
            // the pointer, which is the only way a drag can be told from a click.
            className: [
              css.tab,
              selected ? css.tabActive : '',
              dragging ? css.tabDragging : '',
              landing ? css.tabLanding : '',
              holding === index ? (drag === undefined ? css.tabPressing : css.tabHolding) : ''
            ]
              .filter(Boolean)
              .join(' '),
            style: dragging ? { transform: 'translate(' + String(drag.dx) + 'px, -2px) scale(1.03)' } : undefined,
            draggable: false,
            onClick: () => {
              if (swallowClick.current) {
                swallowClick.current = false
                return
              }
              onChange(item.value)
            },
            onFocus: () => setFocused(index),
            onPointerDown: (event: { button: number; clientX: number; pointerType: string }) => {
              if (onReorder === undefined || event.button !== 0) return
              const bounds = measureTabBounds()
              const startScrollLeft = railRef.current?.scrollLeft ?? 0
              press.current = { index, x: event.clientX, pointerType: event.pointerType, started: false, bounds, startScrollLeft }
              setHolding(index)
              press.current.timer = setTimeout(() => {
                const pending = press.current
                if (pending === undefined || pending.index !== index || pending.started) return
                pending.started = true
                setDrag({ from: index, to: index, dx: 0 })
              }, DRAG_HOLD_MS)
            }
          },
          item.text
        )
      })
    ),
    // Both overlays sit inside the rail's border, over the tabs: the fade masks the letters
    // running under the edge, and the arrow floats above it. Neither is laid out, so the row
    // keeps its width when they appear.

    edges.left
      ? h(
          'button',
          { type: 'button', className: css.stepLeft, 'aria-label': label + ' · ' + stepPreviousLabel, onClick: () => step(-1) },
          h(IconChevronLeftOutlineMedium, { size: 12 })
        )
      : null,
    edges.right
      ? h(
          'button',
          { type: 'button', className: css.stepRight, 'aria-label': label + ' · ' + stepNextLabel, onClick: () => step(1) },
          h(IconChevronRightOutlineMedium, { size: 12 })
        )
      : null
  )
}
