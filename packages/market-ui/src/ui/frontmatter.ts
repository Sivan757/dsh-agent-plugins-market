import { isMap, parseDocument } from 'yaml'

/** Parse an editable document without flattening nested YAML or discarding comments. */
export function frontmatter(text: string) {
  const match = /^(?:\uFEFF)?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text)
  if (/^(?:\uFEFF)?---\r?\n/.test(text) && match === null) throw new Error('Unclosed YAML frontmatter')
  const document = parseDocument(match?.[1] ?? '')
  const error = document.errors[0]
  if (error !== undefined) throw new Error(error.message)
  if (document.contents !== null && !isMap(document.contents)) throw new Error('Frontmatter must be a YAML mapping')
  return { document, body: match === null ? text : text.slice(match[0].length), matched: match !== null, raw: match === null ? '' : match[0].trimEnd() }
}

/**
 * The `argument-hint` frontmatter value a command declares.
 *
 * Both the hyphenated key Claude Code uses and the camelCase alias this panel
 * writes are accepted; anything that is not a string reads as absent.
 */
export function readArgumentHint(text: string): string {
  const { document } = frontmatter(text)
  const fields = (document.toJS() ?? {}) as Record<string, unknown>
  const value = fields['argument-hint'] ?? fields['argumentHint']
  return typeof value === 'string' ? value : ''
}

export function readRoleFields(text: string): { model: string; provider: string; reasoningEffort: string; extensionPreset: string } {
  const { document } = frontmatter(text)
  const fields = (document.toJS() ?? {}) as Record<string, unknown>
  for (const key of ['reasoning_effort', 'reasoningEffort', 'extension_preset', 'extensionPreset']) {
    if (fields[key] !== undefined && (typeof fields[key] !== 'string' || fields[key].trim() === '')) throw new Error(`${key} must be a non-empty string`)
  }
  const effort = typeof fields.reasoning_effort === 'string' ? fields.reasoning_effort.trim() : undefined
  const alias = typeof fields.reasoningEffort === 'string' ? fields.reasoningEffort.trim() : undefined
  if (effort !== undefined && alias !== undefined && effort !== alias) throw new Error('reasoning_effort and reasoningEffort conflict')
  const preset = typeof fields.extension_preset === 'string' ? fields.extension_preset.trim() : undefined
  const presetAlias = typeof fields.extensionPreset === 'string' ? fields.extensionPreset.trim() : undefined
  if (preset !== undefined && presetAlias !== undefined && preset !== presetAlias) throw new Error('extension_preset and extensionPreset conflict')
  return {
    reasoningEffort: effort ?? alias ?? '',
    extensionPreset: preset ?? presetAlias ?? '',
    model: typeof fields.model === 'string' ? fields.model : '',
    provider: typeof fields.provider === 'string' ? fields.provider : ''
  }
}

/** Store the canonical effort key and remove its alias so execution cannot see conflicting values. */
export function updateRoleReasoning(text: string, value: string): string {
  const { document, body, matched } = frontmatter(text)
  if (!matched && value === '') return text
  document.delete('reasoningEffort')
  if (value === '') document.delete('reasoning_effort')
  else document.set('reasoning_effort', value)
  return `---\n${document.toString()}---\n${body}`
}

/** Store the canonical extension_preset key and remove its camelCase alias. */
export function updateRoleExtensionPreset(text: string, value: string): string {
  const { document, body, matched } = frontmatter(text)
  const trimmed = value.trim()
  if (!matched && trimmed === '') return text
  document.delete('extensionPreset')
  if (trimmed === '') document.delete('extension_preset')
  else document.set('extension_preset', trimmed)
  return `---\n${document.toString()}---\n${body}`
}

/** Change only the selected key; retain unknown keys, comments, scalar types and Markdown body. */
export function updateFrontmatter(text: string, key: string, value: unknown): string {
  const { document, body, matched } = frontmatter(text)
  if (value === undefined || value === '') {
    if (!matched) return text
    document.delete(key)
  } else {
    document.set(key, value)
  }
  return `---\n${document.toString()}---\n${body}`
}

/**
 * Switch one skill entry on or off through the harness's own invocation
 * controls. Off means both are off — the model may not invoke the skill and
 * the user may not either — which is the one state every reader of the file
 * agrees on. The panel's own `disabled` key is dropped so an entry an older
 * release or a hand edit disabled migrates on its first toggle.
 */
export function setSkillInvocationEnabled(text: string, enabled: boolean): string {
  const { document, body } = frontmatter(text)
  document.delete('disabled')
  document.set('disable-model-invocation', !enabled)
  document.set('user-invocable', enabled)
  return `---\n${document.toString()}---\n${body}`
}
