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
 * Cross-version support (0.3.x and 0.4.x): npm semver only admits a prerelease when a comparator
 * shares its major.minor.patch tuple. A single `>=0.3.0-rc.1 <0.5.0-0` range would therefore
 * silently reject 0.4.0-rc.1 and make cross-version peers unusable. The range joins the two
 * candidate lines explicitly; bump the 0.4 lower bound when a newer rc on that line becomes the
 * baseline. `devDependencies` pin the exact baseline for build/typecheck, and the default E2E host
 * version is that dev baseline (`DSH_E2E_HOST_VERSION` overrides it for floor compatibility runs).
 */
export const HOST_SUPPORT_FLOOR = '0.3.0-rc.1'
export const HOST_SUPPORT_CEILING = '0.5.0-0'
export const HOST_SUPPORT_RANGE = `>=${HOST_SUPPORT_FLOOR} <0.4.0-0 || >=0.4.0-rc.1 <${HOST_SUPPORT_CEILING}`
