# Agent Note: Role-scoped extension presets

Status: implemented

## Problem

A role child started through `subagent_role` always inherited the parent session's committed `ExtensionSelection`. Session-log measurements showed two mirror-image costs: heavy MCP tool declarations can dominate a main session's static prefix even when rarely called, yet removing those servers from the main session previously left dedicated roles unable to mount them; conversely, lightweight role children inherited the parent's entire MCP and skill catalog even when they only needed built-in tools.

## Decision

Reuse the existing workspace Extension Preset model instead of introducing a third capability-selector format:

- Role card frontmatter accepts `extension_preset` (and camelCase alias `extensionPreset`, rejecting conflicts). Omitted keeps parent inheritance.
- The reserved value `none` resolves to a frozen empty selection (`{ presetId: null, enabledIds: [], frozen: true }`) with zero managed extensions.
- Any other value resolves through a two-layer lookup in `ExtensionPresetStore`: the calling workspace library first, then the user-global library (`extension-presets/user.json`), matching by exact preset ID first and unique exact preset name second. Missing, ambiguous, or unavailable presets fail closed before spawning the child so a role never silently inherits wider parent capabilities.
- `ExtensionRuntime` exposes `resolveRolePreset` and `reserveChildSelection`. `executeAgentRole` resolves and reserves the selection under the minted `childId` before starting the child, and `ExtensionRuntime.initialSelection` consumes that reservation before falling back to `inheritedSelection`. Because `ExtensionSessionState` persists the initial selection as the child's revision 1, resume and fork preserve the role's scope automatically, and `applySelection` stages on-demand MCP/LSP mounts for that child without widening the parent session.
- `GET /api/agent-plugins/extension-presets/catalog` exposes a sessionless directory of saved user-global and workspace presets so the role editor (`RoleMetadataFields`) renders a structured dropdown (with `Inherit session`, `none`, saved presets, and fallback preservation for unknown saved values), while `UserEntryDetail` displays the bound preset with paired zh/en strings.

## Alternatives considered

- **Invent a new role-only capability schema (`mcpServers`, `skills`, `suites` lists in frontmatter).** Rejected: the plugin already ships workspace extension presets with a manager UI, selection projection, and demand-staged mounting. A second selector format would split user configuration and duplicate validation.
- **Fall back to inheriting the parent session when a named preset is missing.** Rejected: fails open and silently grants a child capabilities the role author did not intend.

## Consequences

- Main sessions can stay lean (for example, zero MCP servers) while delegating to specialized roles that mount their own MCP servers or suites on demand.
- Lightweight roles can declare `extension_preset: none` to shed all managed extensions.
- Presets are workspace-scoped; a role referencing a preset by name or ID requires that preset to exist in the calling workspace.

## Verification

- `pnpm run check:refactor`, `pnpm run check:host-alignment`, `docs-site` guide/build/links, `pnpm run build`, `pnpm run check:bundle`, and `pnpm run test` (12/12 Web UI specs on a fresh `0.2.3-alpha.3` host).
- End-to-end headless verification on `0.2.3-alpha.3` via local `magpie` gateway (`auto/deepseek-v4.1-flash`): main session on a zero-MCP preset delegates to a role bound to a Depot MCP preset; main session sees zero `mcp__*` tools while the child mounts and calls the real MCP server tools directly.
