# AGENTS.md

DeepSeek Harness plugin that installs Claude Code / Codex / Cursor / Kimi plugin suites in place and projects skills, MCP servers, hooks, commands, agents, and LSP servers at runtime.

## Reusable seams (check before writing local helpers)

- `packages/market-contracts/src/redaction.ts` — canonical URL, secret-key, error-message, and filesystem-path redaction (`REDACTED_VALUE`, `REDACTED_PATH`, `isSensitiveKey`, `redactUrl`, `redactErrorMessage`, `redactFilePaths`).
- `packages/market-runtime/src/runtime/surfaces/prompt-frame.ts` — canonical prompt framing and single-line sanitization (`frame`, `escapeFrameBody`, `sanitizePromptLine`, `attribute`, `hookLine`).
- `packages/market-runtime/src/runtime/host/mcp-health-section.ts` — host `systemPrompt` section registration pattern (`PromptHost`, `sectionOrderAfter`).
- `packages/market-ui/src/ui/DetailModal.tsx` & `ResourceSurface.tsx` — shared modal shell (`DetailModal`, `FormDialog`) and list/card surface; host primitives come from `@deepseek-ai/dsh-client-ui-primitives` (ledger: [reuse-manifest.md](docs/reference/reuse-manifest.md)).
- `packages/market-ui/src/locales.ts` — paired `zh`/`en` UI copy (`locales-resources.ts`, `locales-extension-presets.ts`).
- `packages/` boundaries: `market-contracts` (pure records) -> `market-catalog` (pure scanning) -> `market-runtime` / `market-mcp` / `market-lsp` / `market-translation` -> `market-bundle` (entry/routes); `market-ui` (client bundle).

## Judgment rules (not mechanically checkable)

- **Reuse host capabilities first**: verify published npm tarballs (`npm view <pkg>@<baseline> dist.tarball`), never assume monorepo source is published. Record deviations in [reuse-manifest.md](docs/reference/reuse-manifest.md) and an Agent Note's `## Alternatives considered`.
- **Validation fails closed**: diagnose and skip malformed manifests, `mcp.json`, or `lspServers` entries into scan notes / status panels; never silently half-mount.
- **Remote writes require user confirmation**: never run `git push`, `git tag`, or `npm publish` without explicit approval (releases are workflow-owned; see [release-process.md](docs/developer/release/release-process.md)).
- **Commit types drive releases**: conventional commits (`feat(scope):`, `fix(scope):`) are parsed by release-please.

## Verification

- Build & full gates: `pnpm run build && pnpm run check:refactor && pnpm run check:bundle`
- Web UI changes: also run `pnpm run test`
- Docs / site changes: also run `pnpm --dir docs-site run check:guide && pnpm --dir docs-site run build && pnpm --dir docs-site run check:links`
- Dependency / host import changes: also run `pnpm run check:host-alignment`
