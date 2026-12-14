# Duplicate functions

Machine-parsed ledger for `pnpm run check:duplication` (`scripts/check-duplicate-functions.mjs`).

- Columns: `fingerprint` (12-char normalized SHA-256) | `copies` | `reason`.
- R1: normalized production body (>= 200 chars) appearing in >= 2 files without a row fails as `duplicate-body`.
- R2: stale row fails as `ledger-stale`.

| fingerprint | copies | reason |
| ----------- | ------ | ------ |
