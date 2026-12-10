/**
 * Render one output style as the exact system-prompt section text.
 *
 * A system prompt section is already system weight, so it takes a Markdown heading and
 * never a `<system-reminder>` frame (see `runtime/surfaces/prompt-frame.ts`). `renderPrompt`
 * joins sections with a blank line and adds no heading of its own, so the heading is part
 * of this text: without it a reader of the assembled prompt cannot tell where the style
 * starts.
 *
 * The wording matches Claude Code's `Output Style: <label>`, and the level stays `##`,
 * which matches the host's multi-paragraph sections; `attribute()` keeps multiple contributors
 * separable, while only one style is active per workspace.
 *
 * The body goes through `escapeFrameBody` even though this section carries no
 * frame. A style is authored text that may be reused inside one later, the
 * escape is idempotent, and it renders identically to a reader.
 *
 * This module lives in the runtime, not the application layer: the escape rule
 * is owned by `prompt-frame.ts`, and the application layer may not reach host
 * effects. The page never calls it either; it renders the server's answer.
 * @module runtime/host/output-style-render
 */
import { OUTPUT_STYLE_HEADING_PREFIX } from '../../../../market-contracts/src/contracts/output-styles.js'
import { escapeFrameBody } from '../surfaces/prompt-frame.js'

/**
 * Render one style as the section text the prompt receives.
 * @param label - the style's display name.
 * @param body - the style's authored or captured text.
 * @returns the section text, or an empty string when the body carries nothing.
 */
export function renderOutputStyleSection(label: string, body: string): string {
  const trimmed = body.trim()
  if (trimmed === '') return ''
  return OUTPUT_STYLE_HEADING_PREFIX + label.trim() + '\n' + escapeFrameBody(trimmed)
}
