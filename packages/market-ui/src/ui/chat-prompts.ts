import type { Translate } from '../i18n.js'
import type { LocaleKey } from '../locales.js'

/** All component surfaces supporting conversational creation ("通过会话创建"). */
export type ChatCreationTarget = 'market' | 'sources' | 'skills' | 'agents' | 'commands' | 'mcp' | 'lsp' | 'instructions' | 'outputStyles' | 'hooks' | 'presets'

const PROMPT_KEYS: Record<ChatCreationTarget, LocaleKey> = {
  market: 'chatPromptMarket',
  sources: 'chatPromptSources',
  skills: 'chatPromptSkills',
  agents: 'chatPromptAgents',
  commands: 'chatPromptCommands',
  mcp: 'chatPromptMcp',
  lsp: 'chatPromptLsp',
  instructions: 'chatPromptInstructions',
  outputStyles: 'chatPromptOutputStyles',
  hooks: 'chatPromptHooks',
  presets: 'chatPromptPresets'
}

/** Build the localized composer prefill prompt for creating or configuring a component in chat. */
export function buildChatCreationPrompt(t: Translate, target: ChatCreationTarget): string {
  return t(PROMPT_KEYS[target])
}
