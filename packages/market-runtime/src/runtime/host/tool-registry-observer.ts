/** Reading the model-facing MCP tools the host registry currently exposes. */

import type { Context } from '@deepseek-ai/cordis'
import { optionalService } from '../core/context.js'

/** One MCP tool observed from the DSH tool registry. */
export interface McpToolSnapshot {
  name: string
  description?: string
  /** The input schema the server advertised, when the host exposes it. */
  parameters?: unknown
}

/** The host tools service subset this plugin reads. */
interface ToolRegistryEntry {
  name: string
  description?: unknown
  parameters?: unknown
}

interface ToolRegistryService {
  getAll?(scope?: object): ReadonlyArray<ToolRegistryEntry>
  schemas?(scope?: string): ReadonlyArray<ToolRegistryEntry>
}

/**
 * The MCP tools the host currently publishes to the model.
 *
 * Reads the published `ToolsService.getAll()` listing API first and falls back
 * to `schemas()` when an older host double only exposes the legacy method; a
 * failing read degrades to an empty observation instead of taking the status
 * surface down.
 * @param tools - the host tools service, when it is mounted.
 * @returns one entry per `mcp__`-namespaced tool.
 */
export function inspectToolRegistry(tools: unknown): McpToolSnapshot[] {
  const service = tools as ToolRegistryService | undefined
  if (service === undefined || typeof service !== 'object' || service === null) return []
  let entries: ReadonlyArray<ToolRegistryEntry> | undefined
  if (typeof service.getAll === 'function') {
    try {
      entries = service.getAll()
    } catch {
      entries = undefined
    }
  }
  if (entries === undefined && typeof service.schemas === 'function') {
    try {
      entries = service.schemas()
    } catch {
      entries = undefined
    }
  }
  if (entries === undefined) return []
  const output: McpToolSnapshot[] = []
  for (const schema of entries) {
    if (typeof schema?.name !== 'string' || !schema.name.startsWith('mcp__')) continue
    const description = typeof schema.description === 'string' ? schema.description : undefined
    output.push({
      name: schema.name,
      ...(description === undefined ? {} : { description }),
      ...(schema.parameters === undefined ? {} : { parameters: schema.parameters })
    })
  }
  return output
}

/** Read the tools service off the plugin context, when the host mounts one. */
export function toolsServiceOf(ctx: Context): unknown {
  return optionalService(ctx, 'tools')
}
