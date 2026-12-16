# Unreachable modules

Machine-parsed ledger for `pnpm run check:modules` (`scripts/check-module-reachability.mjs`).

- Columns: `module` (repo-relative forward-slash path) | `reason`.
- R1: unreachable source module without a row fails as `unreachable-module`.
- R2: reachable row fails as `ledger-stale`.

| module                                                  | reason                                                                                                 |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `packages/market-bundle/src/components/agent-roles.ts`  | Subpath Cordis plugin entry exported at `./agent-roles` and loaded via `cordis.patch.yml`.             |
| `packages/market-bundle/src/components/assistant.ts`    | Subpath Cordis plugin entry exported at `./assistant` and loaded via `cordis.patch.yml`.               |
| `packages/market-bundle/src/components/auto-update.ts`  | Subpath Cordis plugin entry exported at `./auto-update` and loaded via `cordis.patch.yml`.             |
| `packages/market-bundle/src/components/feedback.ts`     | Subpath Cordis plugin entry exported at `./feedback` and loaded via `cordis.patch.yml`.                |
| `packages/market-bundle/src/components/presets.ts`      | Subpath Cordis plugin entry exported at `./presets` and loaded via `cordis.patch.yml`.                 |
| `packages/market-bundle/src/components/translation.ts`  | Subpath Cordis plugin entry exported at `./translation` and loaded via `cordis.patch.yml`.             |
| `packages/market-bundle/src/application/ai-diagnose.ts` | Reachable from the `./assistant` subpath entry (`packages/market-bundle/src/components/assistant.ts`). |
| `packages/market-bundle/src/application/ai-port.ts`     | Reachable from the `./assistant` subpath entry (`packages/market-bundle/src/components/assistant.ts`). |
| `packages/market-bundle/src/application/ai-preset.ts`   | Reachable from the `./assistant` subpath entry (`packages/market-bundle/src/components/assistant.ts`). |
| `packages/market-bundle/src/platform/feedback-tool.ts`  | Reachable from the `./feedback` subpath entry (`packages/market-bundle/src/components/feedback.ts`).   |
| `packages/market-bundle/src/platform/llm-draft.ts`      | Reachable from the `./assistant` subpath entry (`packages/market-bundle/src/components/assistant.ts`). |
| `packages/market-bundle/src/routes-ai.ts`               | Reachable from the `./assistant` subpath entry (`packages/market-bundle/src/components/assistant.ts`). |
