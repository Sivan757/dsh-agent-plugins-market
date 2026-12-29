/**
 * Native host approval gate (`tools/pre-execute`) for high-risk `confirm: true`
 * mutations executed through `agent_plugins_manage` and `agent_plugins_author`.
 *
 * Dry-run previews (`confirm !== true`) and non-destructive reads pass straight
 * through; high-risk writes (hooks, MCP/LSP binary/endpoint configs, source
 * add/checkout-delete, plugin install/uninstall, and destructive deletes) pause
 * for explicit host approval via `ApprovalService`.
 */
import type { Context } from '@deepseek-ai/cordis'
import type { PreToolDecision } from '@deepseek-ai/dsh-tools'
import { AGENT_PLUGINS_MANAGE_TOOL_NAME, maskToolText } from './market-assistant-tools.js'
import { AGENT_PLUGINS_AUTHOR_TOOL_NAME } from './market-author-tool.js'

interface ApprovalPrompt {
  reason: string
  displayReason: { en: string; zh: string }
}

function clipLabel(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = maskToolText(value).trim()
  if (trimmed === '') return undefined
  return trimmed.length > 80 ? `${trimmed.slice(0, 77)}...` : trimmed
}

function ask(en: string, zh: string, detail?: unknown): ApprovalPrompt {
  const suffix = clipLabel(detail)
  const enText = suffix === undefined ? en : `${en} (${suffix})`
  const zhText = suffix === undefined ? zh : `${zh}（${suffix}）`
  return {
    reason: enText,
    displayReason: { en: enText, zh: zhText }
  }
}

function classifyManageMutation(args: Record<string, unknown>): ApprovalPrompt | undefined {
  const action = args['action']
  if (action === 'source') {
    const subAction = args['subAction']
    if (subAction === 'add') {
      return ask('Add plugin marketplace source', '添加插件市场来源', args['url'] ?? args['sourceUrl'])
    }
    if (subAction === 'remove' && args['deleteCheckout'] === true) {
      return ask('Remove plugin source and delete local checkout', '移除插件来源并删除本地签出目录', args['id'] ?? args['sourceId'])
    }
    return undefined
  }
  if (action === 'plugin') {
    const subAction = args['subAction']
    if (subAction === 'install') {
      return ask('Install plugin suite', '安装插件扩展包', args['suiteId'] ?? args['pluginId'] ?? args['sourceUrl'])
    }
    if (subAction === 'uninstall') {
      return ask('Uninstall plugin suite', '卸载插件扩展包', args['suiteId'] ?? args['pluginId'])
    }
    return undefined
  }
  if (action === 'preset' && args['subAction'] === 'delete') {
    return ask('Delete workspace extension preset', '删除工作区扩展预设', args['id'])
  }
  return undefined
}

function classifyAuthorMutation(args: Record<string, unknown>): ApprovalPrompt | undefined {
  const action = args['action']
  if (action === 'hook') {
    if (args['subAction'] === 'append') {
      return ask('Append shell hook to ~/.agents/hooks/hooks.json', '向 ~/.agents/hooks/hooks.json 追加脚本钩子', args['event'])
    }
    if (args['subAction'] === 'dry_run') {
      return ask('Execute hook command dry run on host', '在宿主执行钩子命令试运行', args['event'])
    }
    return undefined
  }
  if (action === 'mcp') {
    if (args['subAction'] === 'add_direct') {
      return ask('Add personal MCP server to ~/.agents/mcp.json', '向 ~/.agents/mcp.json 添加个人 MCP 服务', args['name'])
    }
    if (args['subAction'] === 'delete_direct') {
      return ask('Delete personal MCP server from ~/.agents/mcp.json', '从 ~/.agents/mcp.json 删除个人 MCP 服务', args['name'] ?? args['id'])
    }
    if (args['subAction'] === 'save_override') {
      return ask('Save MCP server configuration override', '保存 MCP 服务配置覆盖', args['id'] ?? args['serverKey'])
    }
    return undefined
  }
  if (action === 'lsp') {
    if (args['subAction'] === 'add_direct') {
      return ask('Add direct language server to ~/.agents/lsp.json', '向 ~/.agents/lsp.json 添加语言服务器', args['name'])
    }
    if (args['subAction'] === 'save_config') {
      return ask('Update language server configuration', '更新语言服务器配置', args['id'] ?? args['name'])
    }
    if (args['subAction'] === 'delete_direct') {
      return ask('Delete direct language server from ~/.agents/lsp.json', '从 ~/.agents/lsp.json 删除语言服务器', args['name'] ?? args['id'])
    }
    return undefined
  }
  if (action === 'delete_markdown') {
    return ask('Delete personal resource file', '删除个人扩展资源文件', args['name'])
  }
  if (action === 'instruction' && args['subAction'] === 'delete') {
    return ask('Delete workspace/global instruction file', '删除工作区或全局指令文件', args['candidate'])
  }
  return undefined
}

/** Determine whether a pending tool call requires explicit user approval before execution. */
export function classifyMarketToolApproval(toolName: string, rawArgs: unknown): ApprovalPrompt | undefined {
  if (typeof rawArgs !== 'object' || rawArgs === null || Array.isArray(rawArgs)) return undefined
  const args = rawArgs as Record<string, unknown>
  if (args['confirm'] !== true) return undefined
  if (toolName === AGENT_PLUGINS_MANAGE_TOOL_NAME) return classifyManageMutation(args)
  if (toolName === AGENT_PLUGINS_AUTHOR_TOOL_NAME) return classifyAuthorMutation(args)
  return undefined
}

/**
 * Register the `tools/pre-execute` approval gate for high-risk
 * `agent_plugins_manage` and `agent_plugins_author` mutations.
 */
export function mountMarketToolApproval(ctx: Context): () => void {
  if (typeof (ctx as { on?: unknown }).on !== 'function') return () => {}
  return ctx.on('tools/pre-execute', (exec, next): Promise<PreToolDecision> => {
    const prompt = classifyMarketToolApproval(exec.name, exec.arguments)
    if (prompt === undefined) return next()
    return Promise.resolve({
      kind: 'ask',
      reason: prompt.reason,
      displayReason: prompt.displayReason
    })
  })
}
