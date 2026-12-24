/**
 * One instruction file, opened for reading.
 *
 * The list is scanned to answer "what does the model receive"; this dialog answers
 * "and what is in this one, and where does it live". Editing is a deliberate second
 * step from here: clicking a row used to drop the reader straight into an editor,
 * which made browsing feel like an unsaved change waiting to happen.
 *
 * @module features/instructions/InstructionDetail
 */
import { Fragment, createElement as h, type ReactNode } from 'react'
import { Button, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import type { InstructionRow } from '../../api.js'
import type { Translate } from '../../i18n.js'
import { DetailModal } from '../../ui/DetailModal.js'
import { KvGrid, kvCell } from '../../ui/DetailRows.js'
import { MarkdownDocument } from '../../ui/MarkdownDocument.js'
import { StatusBand, type BandTone } from '../../ui/StatusBand.js'
import { statusLocaleKey } from './instructions-view-model.js'
import panelCss from '../../ui/panel.module.css'

/** The dialog's inputs. */
export interface InstructionDetailProps {
  t: Translate
  row: InstructionRow
  /** The rendered baseline's byte cap, for the share line. */
  budget: number
  onClose: () => void
  /** Editing is the page's job; a read-only caller (the preset manager) omits both actions. */
  onEdit?: () => void
  onDelete?: () => void
}

/**
 * The scope as a reader names it.
 *
 * @param t - the dictionary.
 * @param row - the row being shown.
 * @returns the scope's own label, naming the root when the row is user-global.
 */
function scopeLabel(t: Translate, row: InstructionRow): string {
  if (row.scope === 'project') return t('instructionsGroupProject')
  return row.scope === 'agents-global' ? t('instructionsScopeAgentsGlobal') : t('instructionsScopeUserGlobal')
}

function bandPropsForStatus(status: InstructionRow['status']): { dot: 'done' | 'warning' | 'idle'; tone: BandTone } {
  if (status === 'loaded') return { dot: 'done', tone: 'success' }
  if (status === 'truncated' || status === 'over-budget' || status === 'source-over-budget') return { dot: 'warning', tone: 'warn' }
  return { dot: 'idle', tone: 'neutral' }
}

/** One instruction file's detail: where it lives, what it contributes, what it says. */
export function InstructionDetail({ t, row, budget, onClose, onEdit, onDelete }: InstructionDetailProps): ReactNode {
  const preview = row.content ?? undefined
  const band = bandPropsForStatus(row.status)
  return h(DetailModal, {
    open: true,
    onClose,
    title: row.candidate,
    closeLabel: t('mcpClose'),
    actions: [
      onDelete === undefined ? null : h(Button, { key: 'delete', variant: 'ghost', onClick: onDelete }, t('panelDelete')),
      onEdit === undefined ? null : h(Button, { key: 'edit', variant: 'primary', onClick: onEdit }, t('instructionsEdit'))
    ],
    children: h(
      'div',
      { className: panelCss.detailStack },
      h(StatusBand, {
        t,
        dot: band.dot,
        tone: band.tone,
        labels: h(Fragment, null, statusTag(t, row), h(Tag, null, scopeLabel(t, row))),
        mono: row.path
      }),
      h(
        'div',
        { className: panelCss.block },
        h('h4', { className: panelCss.blockHead }, t('instructionsDetailChain')),
        h(KvGrid, {
          cells: [
            row.path !== row.displayPath ? kvCell(t('instructionsDetailPath'), row.path, true) : null,
            row.size === undefined ? null : kvCell(t('instructionsDetailSize'), t('instructionsRowSize', { bytes: row.size })),
            kvCell(t('instructionsDetailShare'), t('instructionsDetailShareValue', { used: String(row.size ?? 0), budget: String(budget) })),
            row.duplicateOf === undefined ? null : kvCell(t('instructionsDetailDuplicateOf'), row.duplicateOf, true)
          ]
        })
      ),
      h(
        'div',
        { className: panelCss.block },
        h('h4', { className: panelCss.blockHead }, t('instructionsPreviewLabel')),
        preview === undefined ? h('p', { className: panelCss.detailProse }, t('instructionsDetailNoPreview')) : h(MarkdownDocument, { text: preview, t })
      )
    )
  })
}

/** The status chip one row wears in the list: kept next to the dialog for callers. */
export function statusTag(t: Translate, row: InstructionRow): ReactNode {
  const tone =
    row.status === 'loaded'
      ? ('success' as const)
      : row.status === 'missing' || row.status === 'not-included' || row.status === 'duplicate'
        ? ('quiet' as const)
        : ('danger' as const)
  return h(Tag, { tone }, t(statusLocaleKey(row.status)))
}
