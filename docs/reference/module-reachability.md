# Unreachable modules

Machine-parsed ledger for `pnpm run check:modules` (`scripts/check-module-reachability.mjs`).

- Columns: `module` (repo-relative forward-slash path) | `reason`.
- R1: unreachable source module without a row fails as `unreachable-module`.
- R2: reachable row fails as `ledger-stale`.

| module | reason |
| ------ | ------ |
