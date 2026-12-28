# AGENTS.md Quality Criteria

This rubric is aligned with `/init`: concise, high-signal instruction files pass cleanly without padding.

## Scoring Rubric (100 points)

### 1. Commands & Workflows (20 points)
- **20**: Non-obvious build, test, lint, and verification commands documented with required flags/sequences (manifest defaults like bare `npm test` are optional unless non-standard).
- **15**: Most key commands present; minor workflow gaps.
- **10**: Basic commands only; missing verification or env sequence.
- **5**: Few commands or mostly stale.
- **0**: No actionable commands where non-obvious ones exist.

### 2. Architecture Clarity (20 points)
- **20**: Concise map of key directories, module boundaries, or entry points (not an exhaustive file-by-file listing).
- **15**: Good high-level layout with minor gaps.
- **10**: Sparse or incomplete structure hints.
- **5**: Vague or misleading layout notes.
- **0**: No structural context in a multi-module/non-trivial repo.

### 3. Non-Obvious Patterns & Gotchas (15 points)
- **15**: Gotchas, invariants, required env vars, and "why" constraints captured (or N/A explicitly clear in tiny repos).
- **10**: Some patterns documented.
- **5**: Minimal gotcha coverage where pitfalls exist.
- **0**: Undocumented traps causing repeated errors.

### 4. Conciseness (15 points)
- **15**: Dense, high-signal lines ("would omitting this cause mistakes?"); well within DSH's 65,536-byte total / 1,048,576-byte per-file caps.
- **10**: Mostly concise, minor padding.
- **5**: Verbose explanations, tone rules better suited for Output Styles, or exhaustive file trees.
- **0**: Bloated with generic advice or obvious restatements.

### 5. Currency (15 points)
- **15**: Commands work, file paths exist, tech stack matches repo.
- **10**: Mostly current, minor staleness.
- **5**: Several broken paths or outdated commands.
- **0**: Severely out of date.

### 6. Actionability (15 points)
- **15**: Copy-pasteable commands, concrete rules, real paths.
- **10**: Mostly actionable.
- **5**: Vague advice ("write clean code", "test thoroughly").
- **0**: Purely theoretical.

## Red Flags

- Total chain bytes approaching or exceeding **65,536 bytes** (broader global/root files get dropped first)
- Any single file exceeding **1,048,576 bytes** (never loaded)
- Repeated trimmed content across `AGENTS.md` / `CLAUDE.md` in the same directory or across `~/.dsh/AGENTS.md` / `~/.agents/AGENTS.md`
- Stale commands, deleted paths, or references to unsupported features (e.g., `@import` directives)
- Tone/formatting prose that belongs in a DSH **Output Style**
- Exhaustive file-by-file directory trees or generic coding platitudes
