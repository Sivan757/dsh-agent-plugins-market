import { createElement as h, type ReactNode } from 'react'
import { MarkdownText } from '@deepseek-ai/dsh-client-ui-primitives'
import type { Translate } from '../i18n.js'
import { frontmatter } from './frontmatter.js'
import css from './detail.module.css'

/**
 * Render one document: rendered Markdown body first, with raw YAML frontmatter
 * tucked into a collapsed disclosure so metadata stays inspectable without
 * burying the document heading.
 */
export function MarkdownDocument({ text, t }: { text: string; t: Translate }): ReactNode {
  let parsed: ReturnType<typeof frontmatter>
  try {
    parsed = frontmatter(text)
  } catch (error) {
    return h('div', { role: 'alert', className: css.error }, t('personaMetadataInvalid'), ' ', error instanceof Error ? error.message : String(error))
  }
  return h(
    'div',
    { className: css.preview },
    parsed.raw === ''
      ? null
      : h(
          'details',
          { className: css.frontmatterDetails },
          h('summary', { className: css.frontmatterSummary }, t('frontmatterSummary')),
          h('pre', { className: css.frontmatter }, parsed.raw)
        ),
    h(MarkdownText, { text: parsed.body, labels: { code: { copyLabel: t('mdCodeCopy'), copiedLabel: t('mdCodeCopied') }, footnotes: t('mdFootnotes') } })
  )
}
