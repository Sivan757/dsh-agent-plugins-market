/**
 * System-prompt section projecting enterprise `managedInstructions` into every session.
 *
 * Mounted globally once on the host `systemPrompt` service, after `MCP_SERVERS`
 * and `market:mcp-health`. Returns an empty string while no enterprise
 * `managedInstructions` is active so sessions without managed instructions pay
 * zero prompt tokens.
 *
 * @module runtime/host/managed-instructions-section
 */
import type { Context } from '@deepseek-ai/cordis'
import type { EnterprisePolicyDocument } from '../../../../market-contracts/src/contracts/policy.js'
import { sectionOrderAfter, type PromptHost } from './mcp-health-section.js'
import { escapeFrameBody, frame, sanitizePromptLine } from '../surfaces/prompt-frame.js'

/** Unique system-prompt section name for enterprise managed instructions. */
export const MANAGED_INSTRUCTIONS_SECTION_NAME = 'market:managed-instructions'

/**
 * Render the framed enterprise `managedInstructions` block, or an empty string
 * when no managed instructions are configured.
 * @param policy - active merged enterprise policy document, if any.
 */
export function managedInstructionsSectionText(policy: EnterprisePolicyDocument | undefined): string {
  const instructions = policy?.governance.managedInstructions?.trim()
  if (instructions === undefined || instructions === '') return ''
  const org = policy?.orgName ? sanitizePromptLine(policy.orgName, 128) : ''
  const heading = org === '' ? '## Enterprise managed instructions' : `## Enterprise managed instructions (${org})`
  return frame([heading, '', escapeFrameBody(instructions)].join('\n'))
}

/**
 * Mount the enterprise `managedInstructions` section on the host `systemPrompt` service.
 * @param ctx - context whose `systemPrompt` service receives the section.
 * @param policy - getter returning the active merged enterprise policy document.
 * @returns disposer unregistering the section.
 */
export function mountManagedInstructionsSection(ctx: Context, policy: () => EnterprisePolicyDocument | undefined): () => void {
  const prompt = (ctx as unknown as { get?: (name: string) => unknown }).get?.('systemPrompt') as PromptHost | null | undefined
  if (prompt == null || typeof prompt.section !== 'function') return () => {}
  return prompt.section({
    name: MANAGED_INSTRUCTIONS_SECTION_NAME,
    order: sectionOrderAfter(prompt, 'MCP_SERVERS', 2),
    interpolate: false,
    text: () => managedInstructionsSectionText(policy())
  })
}
