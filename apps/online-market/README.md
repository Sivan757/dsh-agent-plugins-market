# Agent 扩展市场 · Agent Plugins Directory (ToolBay MVP)

Self-contained bilingual (`中文` / `English`) online directory for [DeepSeek Harness (`dsh-agent-plugins-market`)](https://github.com/Sivan757/dsh-agent-plugins-market), designed for zero-dependency static hosting on **兔贝 ToolBay**.

## Files

- [sources.json](sources.json) — Curated metadata for 37 authentic Agent Plugin, Skill, and MCP repositories (including the 3 first-party plugins in `plugins/`).
- [build.mjs](build.mjs) — Zero-dependency Node ESM builder that reads `sources.json`, scans `plugins/{plugin-dev,toolkit,engineering}` live from disk, and emits `dist/catalog.json` and `dist/index.html`.
- [ingest.mjs](ingest.mjs) — Automated repository and archive ingestion script supporting `--url <https://github.com/owner/repo>`, `--archive <https://.../plugin.zip> --version <ver>`, and `--from-toolbay <submissions.json>` community queue import (including version releases).
- [verify.mjs](verify.mjs) — Automated validator checking bundle size (`< 2 MiB`), zero external CDN assets, zero manual `/_sdk/toolbay.js` tag, `zh`/`en`/`ja` locale wiring, archive ZIP inspector & version release wiring, `dsh://` URL schema links, `submissions` table wiring, valid inline JS syntax, bilingual parity, strict terminology compliance, and live first-party component counts.
- `src/` — Inline-ready source files (`template.html`, `styles.css`, `app.js`).
- `dist/` — Generated static artifacts (`index.html`, `catalog.json`).

## Rebuild, Ingest & Verify

```sh
node apps/online-market/build.mjs && node apps/online-market/verify.mjs && node apps/online-market/ingest.mjs --self-test
```

Auto-ingest a new GitHub repository, a versioned `.zip`/`.tar.gz` archive release, or exported community submissions from ToolBay:

```sh
node apps/online-market/ingest.mjs --url https://github.com/owner/repo --build
node apps/online-market/ingest.mjs --archive https://example.com/my-pack-1.1.0.zip --version 1.1.0 --package-id my-pack --build
toolbay data query agent-plugins-market submissions --limit 100 --json > /tmp/submissions.json
node apps/online-market/ingest.mjs --from-toolbay /tmp/submissions.json --build
```

You can also open `apps/online-market/dist/index.html` directly in any browser offline; all `window.ToolBay` SDK calls (including optional `ToolBay.blobs.upload`) are strictly guarded so local preview works without errors. Non-Git authors can pick a local `.zip`/`.tar.gz` to inspect capabilities & compute SHA-256 directly in the browser, publish initial releases or incremental version updates, and generate verified DSH chat prompts / `#/agent-plugins/import` / `dsh://agent-plugins/import` links with `kind=archive`, `version`, and `sha256`.

## Deploy to ToolBay

Install the ToolBay CLI and authenticate via OAuth2:

```sh
npm install -g https://toolbay.kapukapu.cn/downloads/toolbay-cli.tgz
toolbay login --server https://toolbay.kapukapu.cn
```

Deploy the self-contained HTML artifact:

```sh
toolbay deploy apps/online-market/dist/index.html \
  --slug agent-plugins-market \
  --name "Agent 扩展市场" \
  --visibility public \
  --json
```

Inspect usage analytics, zero-result search logs, and submitted repository requests:

```sh
toolbay stats agent-plugins-market --days 7 --json
toolbay data query agent-plugins-market search_misses --json
toolbay feedback agent-plugins-market --status open --json
```
