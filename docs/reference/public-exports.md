# Published export ledger

Machine-parsed ledger for `pnpm run check:exports` (`scripts/check-dead-exports.mjs`).

- Columns: `package` (`market-*`) | `export` (exact name) | `reason`.
- R1: entry export with no consumer outside its package and no row fails as `orphan-export`.
- R2/R3: unknown package or stale row fails the gate.

| package | export | reason |
| ------- | ------ | ------ |
