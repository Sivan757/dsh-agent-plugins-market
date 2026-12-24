/** A source tab with trailing edit/delete fade controls and hover name marquee. */
import { createElement as h, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { Translate } from '../i18n.js'
import css from './source-strip.module.css'

export interface SourceTabProps {
  t: Translate
  active?: boolean
  label: string
  /** Hover hint for the tab (e.g. scan diagnostics); undefined falls back to full label. */
  title?: string
  onSelect: () => void
  onDelete?: () => void
  onEdit?: () => void
  /** Accessible name for the delete control; callers whose domain names
   * deletion differently pass their own (the market keeps the shared
   * remove label). */
  deleteTitle?: string
}

/** A source chip with a trailing fade control plate and smooth hover scroll for truncated ids. */
export function SourceTab(props: SourceTabProps): ReactNode {
  const { t, active = false, label, title, onSelect, onDelete, onEdit, deleteTitle } = props
  const wrapRef = useRef<HTMLSpanElement | null>(null)
  const textRef = useRef<HTMLSpanElement | null>(null)
  const [marquee, setMarquee] = useState<{ dist: number; dur: number } | undefined>(undefined)

  const hasControls = onEdit !== undefined || onDelete !== undefined
  const startScroll = (): void => {
    const wrap = wrapRef.current
    const text = textRef.current
    if (wrap === null || text === null) return
    const clearance = (onEdit !== undefined ? 20 : 0) + (onDelete !== undefined ? 20 : 0) + (hasControls ? 8 : 0)
    const dist = Math.max(0, Math.ceil(text.scrollWidth - Math.max(24, wrap.clientWidth - clearance)))
    if (dist <= 2) {
      setMarquee(undefined)
      return
    }
    const dur = Math.max(2.0, Math.min(8.0, dist / 36))
    setMarquee({ dist, dur })
  }
  const stopScroll = (): void => {
    setMarquee(undefined)
  }

  const textStyle = marquee === undefined ? undefined : ({ '--src-scroll-dist': `-${marquee.dist}px`, '--src-scroll-dur': `${marquee.dur.toFixed(2)}s` } as CSSProperties)

  return h(
    'div',
    {
      className: active ? css.srcTabOn : css.srcTab,
      title: title === undefined ? label : `${label} — ${title}`,
      // The whole chip selects the source, not only the run of characters
      // that spell its name: the chip's own padding is part of the target,
      // and the trailing controls keep their clicks to themselves.
      onMouseEnter: startScroll,
      onMouseLeave: stopScroll,
      onClick: onSelect
    },
    h(
      'button',
      {
        type: 'button',
        className: css.srcTabMain,
        // The name stays a real control for the keyboard and for assistive
        // technology. Its click stops here so the chip's own handler does
        // not select the source a second time.
        onFocus: startScroll,
        onBlur: stopScroll,
        onClick: (event: { stopPropagation(): void }) => {
          event.stopPropagation()
          onSelect()
        }
      },
      h(
        'span',
        { ref: wrapRef, className: css.srcTabTextWrap },
        h(
          'span',
          {
            ref: textRef,
            className: css.srcTabText,
            ...(marquee === undefined ? {} : { 'data-scrolling': 'true', style: textStyle })
          },
          label
        )
      )
    ),
    !hasControls
      ? null
      : h(
          'span',
          { className: css.srcTabControls },
          onEdit === undefined
            ? null
            : h(
                'button',
                {
                  type: 'button',
                  className: css.srcTabEdit,
                  title: t('editSource'),
                  'aria-label': t('editSource'),
                  onClick: (event: { stopPropagation(): void }) => {
                    event.stopPropagation()
                    onEdit()
                  }
                },
                '✎'
              ),
          onDelete === undefined
            ? null
            : h(
                'button',
                {
                  type: 'button',
                  className: css.srcTabDel,
                  title: deleteTitle ?? t('remove'),
                  ...(deleteTitle === undefined ? {} : { 'aria-label': deleteTitle }),
                  onClick: (event: { stopPropagation(): void }) => {
                    event.stopPropagation()
                    onDelete()
                  }
                },
                '×'
              )
        )
  )
}
