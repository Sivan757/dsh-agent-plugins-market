import { Fragment, createElement as h, useState, type ReactNode } from 'react'
import { Button, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ExtensionDetail, ExtensionHookRunResult } from '../../../market-contracts/src/contracts/extension-presets.js'
import type { Translate } from '../i18n.js'
import { runExtensionHook } from '../api.js'
import { DetailModal } from './DetailModal.js'
import { KvGrid, kvCell } from './DetailRows.js'
import { StatusBand } from './StatusBand.js'
import { clientErrorMessage } from './error-message.js'
import css from './hook-detail.module.css'
import panel from './panel.module.css'

/** One dry run's own state: in flight, one bounded result, or the request's failure. */
type RunState = { status: 'running' } | { status: 'done'; result: ExtensionHookRunResult } | { status: 'failed'; message: string }

/**
 * The read-only declaration, then one on-demand dry run.
 */
export function HookDetailModal({ detail, t, onClose }: { detail: Extract<ExtensionDetail, { kind: 'hook' }>; t: Translate; onClose: () => void }): ReactNode {
  const [run, setRun] = useState<RunState | undefined>(undefined)
  const support = detail.support === 'supported' ? t('hooksFilterSupported') : t(detail.support === 'supported-partial' ? 'hooksEventPartial' : 'hooksEventUnsupported')
  // A rejected declaration carries no admitted hook, so it offers no run.
  const runnable = detail.command !== undefined && detail.hookIndex !== undefined
  const start = (): void => {
    setRun({ status: 'running' })
    runExtensionHook({
      sourceId: detail.sourceId,
      suiteId: detail.suiteId,
      event: detail.event,
      hookIndex: detail.hookIndex,
      ...(detail.sessionId === undefined ? {} : { sessionId: detail.sessionId })
    })
      .then(result => setRun({ status: 'done', result }))
      .catch(caught => setRun({ status: 'failed', message: clientErrorMessage(t, caught) }))
  }
  const dot = detail.support === 'supported' ? 'done' : detail.support === 'supported-partial' ? 'warning' : 'idle'
  const tone = detail.support === 'supported' ? 'success' : detail.support === 'supported-partial' ? 'warn' : 'neutral'
  return h(
    DetailModal,
    {
      open: true,
      title: detail.provenance,
      closeLabel: t('mcpClose'),
      onClose,
      actions: runnable ? [h(Button, { key: 'run', variant: 'outline', disabled: run?.status === 'running', onClick: start }, t('hookRunStart'))] : undefined
    },
    h(
      'div',
      { className: panel.detailStack },
      h(StatusBand, {
        t,
        dot,
        tone,
        labels: h(
          Fragment,
          null,
          h(Tag, { tone: detail.support === 'supported' ? 'success' : detail.support === 'supported-partial' ? 'warning' : 'outline' }, support),
          h(Tag, { tone: 'outline' }, detail.event),
          detail.matcher === undefined ? null : h(Tag, { tone: 'outline' }, t('hookDetailMatcher') + ' ' + detail.matcher)
        ),
        mono: detail.command
      }),
      h(
        'section',
        { className: panel.block },
        h('h3', { className: panel.blockHead }, t('hookDetailOverview')),
        h(KvGrid, {
          cells: [
            kvCell(t('hookDetailPosition'), detail.hookIndex === undefined ? '—' : t('hookDetailPositionValue', { index: detail.hookIndex + 1 })),
            kvCell(t('hookDetailTimeout'), detail.timeoutSec === undefined ? t('hookRunTimeoutInherited') : t('hookDetailSeconds', { count: detail.timeoutSec })),
            kvCell(t('hookDetailSuite'), detail.sourceId, true)
          ]
        })
      ),
      detail.diagnostic === undefined
        ? null
        : h('section', { className: panel.block }, h('h3', { className: panel.blockHead }, t('hookDetailDiagnostic')), h('p', { className: css.status }, detail.diagnostic)),
      runnable
        ? h(
            'section',
            { className: panel.block },
            h('h3', { className: panel.blockHead }, t('hookDetailRunResult')),
            run === undefined ? h('p', { className: css.status }, t('hookRunIdle')) : resultBlock(run, t)
          )
        : null
    )
  )
}

/** The server's stable failure codes read as sentences; any other error keeps its own words. */
function runErrorText(error: string, t: Translate): string {
  if (error === 'hook-run-unknown-declaration') return t('hookRunUnknownDeclaration')
  if (error === 'hook-run-no-command') return t('hookRunNoCommand')
  if (error === 'hook-run-shell-unavailable') return t('hookRunShellUnavailable')
  return error
}

/** One dry run's outcome: the status line first, then whichever stream the command wrote. */
function resultBlock(run: RunState, t: Translate): ReactNode {
  if (run.status === 'running') return h('p', { className: css.status, role: 'status' }, t('hookRunRunning'))
  if (run.status === 'failed') return h('p', { className: css.failure, role: 'alert' }, t('hookRunFailed') + ': ' + run.message)
  const { result } = run
  const line = [t('hookRunExit', { code: result.exitCode ?? '-' }), t('hookRunDuration', { ms: Math.round(result.durationMs) }), t('hookRunSynthetic')]
  if (result.timedOut) line.push(t('hookRunTimedOut'))
  if (result.truncated) line.push(t('hookRunTruncated'))
  const wrote = result.stdout !== '' || result.stderr !== ''
  return h(
    'div',
    { className: css.stack },
    h(
      'p',
      { className: result.error === undefined ? css.status : css.failure, role: result.error === undefined ? 'status' : 'alert' },
      result.error === undefined ? line.join(' · ') : runErrorText(result.error, t)
    ),
    result.error === undefined ? null : h('p', { className: css.status }, line.join(' · ')),
    result.stdout === '' ? null : h('div', null, h('p', { className: css.streamLabel }, t('hookRunStdout')), h('pre', { className: panel.monoBlock }, result.stdout)),
    result.stderr === '' ? null : h('div', null, h('p', { className: css.streamLabel }, t('hookRunStderr')), h('pre', { className: panel.monoBlock }, result.stderr)),
    result.error !== undefined || wrote ? null : h('p', { className: css.status }, t('hookRunEmpty'))
  )
}
