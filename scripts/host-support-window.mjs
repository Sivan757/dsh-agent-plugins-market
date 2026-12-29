/**
 * The support window every consumer-facing host pin carries.
 *
 * A caret range is an anchor, not a contract: `^0.2.1-rc.5` excludes the `0.2.1-rc.4` candidate
 * the host shipped the day before, and a host that refuses an unmet peer range marks the plugin
 * incompatible on its own plugin page. The window states the two facts a consumer needs — the
 * oldest host release this code runs on, and the major line it never crosses — so a candidate
 * between them keeps working without a release here.
 *
 * The floor is the version this repository builds and tests against. It moves only when the
 * plugin drops a release line on purpose; a floor older than anything CI builds is a claim with
 * no evidence behind it. `baselineFrom` in the gate still decides which exact version this
 * repository builds against.
 * The window covers one host release line. Cross-line compatibility is not claimed:
 * self-provisioned packages (`dsh-lsp`, `dsh-lsp-stdio`, `dsh-tool-lsp`, `dsh-hook-protocol`)
 * carry exact peer dependencies on host packages of their own line (0.4.0-rc.1 needs
 * cordis ~4.3.0 and dsh-llm 0.4.0-rc.1). A union range spanning 0.3.x and 0.4.x therefore pulls
 * 0.4.x capability packages onto a 0.3.x host with unmet peers. `devDependencies` pin the exact
 * baseline for build/typecheck, and the default E2E host version is that dev baseline
 * (`DSH_E2E_HOST_VERSION` overrides it).
 */
export const HOST_SUPPORT_FLOOR = '0.4.0-rc.1'
export const HOST_SUPPORT_CEILING = '0.5.0-0'
export const HOST_SUPPORT_RANGE = `>=${HOST_SUPPORT_FLOOR} <${HOST_SUPPORT_CEILING}`
