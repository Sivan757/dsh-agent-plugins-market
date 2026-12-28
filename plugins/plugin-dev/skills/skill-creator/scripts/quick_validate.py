#!/usr/bin/env python3
"""Quick validation script for DSH-native skills."""

import re
import sys
from pathlib import Path

try:
    import yaml  # type: ignore
except ImportError:  # pragma: no cover - stdlib fallback when PyYAML is absent
    yaml = None

ALLOWED_PROPERTIES = {
    "name",
    "description",
    "license",
    "allowed-tools",
    "metadata",
    "compatibility",
    "disable-model-invocation",
    "user-invocable",
}
BOOLEAN_PROPERTIES = ("disable-model-invocation", "user-invocable")
NAME_RE = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")
LINE_BUDGET = 300


def _coerce_scalar(raw: str):
    """Parse a scalar YAML value without PyYAML."""
    val = raw.strip()
    if not val:
        return ""
    if (val.startswith('"') and val.endswith('"') and len(val) >= 2) or (
        val.startswith("'") and val.endswith("'") and len(val) >= 2
    ):
        return val[1:-1]
    lower = val.lower()
    if lower == "true":
        return True
    if lower == "false":
        return False
    if val.startswith("[") and val.endswith("]"):
        inner = val[1:-1].strip()
        if not inner:
            return []
        return [_coerce_scalar(part) for part in inner.split(",")]
    return val


def _parse_frontmatter_fallback(text: str) -> dict:
    """Minimal stdlib YAML frontmatter parser covering scalars, blocks, lists, and shallow maps."""
    lines = text.splitlines()
    data: dict = {}
    i = 0
    while i < len(lines):
        line = lines[i]
        stripped = line.strip()
        if not stripped or stripped.startswith("#"):
            i += 1
            continue
        if line.startswith(" ") or line.startswith("\t"):
            raise ValueError(f"Unexpected indentation at frontmatter line {i + 1}")
        if ":" not in line:
            raise ValueError(f"Expected 'key: value' at frontmatter line {i + 1}")
        key, rest = line.split(":", 1)
        key = key.strip()
        if not key:
            raise ValueError(f"Empty key at frontmatter line {i + 1}")
        rest_stripped = rest.strip()

        if rest_stripped in (">", "|", ">-", "|-"):
            block_lines: list[str] = []
            i += 1
            while i < len(lines):
                nxt = lines[i]
                if nxt.strip() == "":
                    block_lines.append("")
                    i += 1
                    continue
                if nxt.startswith(" ") or nxt.startswith("\t"):
                    block_lines.append(nxt.strip())
                    i += 1
                else:
                    break
            joiner = "\n" if rest_stripped.startswith("|") else " "
            data[key] = joiner.join(part for part in block_lines if part != "").strip()
            continue

        if rest_stripped == "":
            # Nested list or mapping
            i += 1
            items: list = []
            nested: dict = {}
            mode = None
            while i < len(lines):
                nxt = lines[i]
                if not nxt.strip() or nxt.strip().startswith("#"):
                    i += 1
                    continue
                if not (nxt.startswith(" ") or nxt.startswith("\t")):
                    break
                sub = nxt.strip()
                if sub.startswith("- "):
                    if mode == "dict":
                        raise ValueError(f"Mixed list/mapping under '{key}'")
                    mode = "list"
                    items.append(_coerce_scalar(sub[2:]))
                elif ":" in sub:
                    if mode == "list":
                        raise ValueError(f"Mixed list/mapping under '{key}'")
                    mode = "dict"
                    nk, nv = sub.split(":", 1)
                    nested[nk.strip()] = _coerce_scalar(nv)
                else:
                    raise ValueError(f"Invalid nested entry under '{key}': {sub}")
                i += 1
            data[key] = items if mode == "list" else nested if mode == "dict" else ""
            continue

        data[key] = _coerce_scalar(rest_stripped)
        i += 1
    return data


def _parse_frontmatter(frontmatter_text: str) -> dict:
    if yaml is not None:
        parsed = yaml.safe_load(frontmatter_text)
    else:
        parsed = _parse_frontmatter_fallback(frontmatter_text)
    if not isinstance(parsed, dict):
        raise ValueError("Frontmatter must be a YAML dictionary")
    return parsed


def validate_skill(skill_path):
    """Validate a DSH skill directory and return (valid, message)."""
    skill_path = Path(skill_path)

    skill_md = skill_path / "SKILL.md"
    if not skill_md.exists():
        return False, "SKILL.md not found"

    content = skill_md.read_text(encoding="utf-8")
    if not content.startswith("---\n") and not content.startswith("---\r\n"):
        return False, "No YAML frontmatter found"

    match = re.match(r"^---\r?\n(.*?)\r?\n---(?:\r?\n|$)", content, re.DOTALL)
    if not match:
        return False, "Invalid frontmatter format"

    frontmatter_text = match.group(1)

    try:
        frontmatter = _parse_frontmatter(frontmatter_text)
    except Exception as e:
        return False, f"Invalid YAML in frontmatter: {e}"

    unexpected_keys = set(frontmatter.keys()) - ALLOWED_PROPERTIES
    if unexpected_keys:
        return False, (
            f"Unexpected key(s) in SKILL.md frontmatter: {', '.join(sorted(unexpected_keys))}. "
            f"Allowed properties are: {', '.join(sorted(ALLOWED_PROPERTIES))}"
        )

    if "name" not in frontmatter:
        return False, "Missing 'name' in frontmatter"
    if "description" not in frontmatter:
        return False, "Missing 'description' in frontmatter"

    name = frontmatter.get("name")
    if not isinstance(name, str):
        return False, f"Name must be a string, got {type(name).__name__}"
    name = name.strip()
    if not name:
        return False, "Name cannot be empty"
    if not (3 <= len(name) <= 50):
        return False, f"Name '{name}' must be 3-50 characters (got {len(name)})"
    if not NAME_RE.match(name):
        return False, (
            f"Name '{name}' must be kebab-case (lowercase letters, digits, single hyphens)"
        )
    expected_name = skill_path.resolve().name
    if name != expected_name:
        return False, f"Name '{name}' must match skill directory name '{expected_name}'"

    description = frontmatter.get("description")
    if not isinstance(description, str):
        return False, f"Description must be a string, got {type(description).__name__}"
    description = description.strip()
    if not description:
        return False, "Description cannot be empty"
    if "<" in description or ">" in description:
        return False, "Description cannot contain angle brackets (< or >)"
    if len(description) > 1024:
        return False, (
            f"Description is too long ({len(description)} characters). Maximum is 1024 characters."
        )

    for bool_key in BOOLEAN_PROPERTIES:
        if bool_key in frontmatter and not isinstance(frontmatter[bool_key], bool):
            return False, (
                f"'{bool_key}' must be a boolean (true/false), got {type(frontmatter[bool_key]).__name__}"
            )

    compatibility = frontmatter.get("compatibility", "")
    if compatibility:
        if not isinstance(compatibility, str):
            return False, f"Compatibility must be a string, got {type(compatibility).__name__}"
        if len(compatibility) > 500:
            return False, (
                f"Compatibility is too long ({len(compatibility)} characters). Maximum is 500 characters."
            )

    line_count = len(content.splitlines())
    if line_count > LINE_BUDGET:
        return True, (
            f"Skill is valid! Notice: SKILL.md has {line_count} lines "
            f"(exceeds {LINE_BUDGET}-line context-budget guideline; consider moving detail into references/ or scripts/)."
        )

    return True, "Skill is valid!"


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print("Usage: python quick_validate.py <skill_directory>")
        sys.exit(1)

    valid, message = validate_skill(sys.argv[1])
    print(message)
    sys.exit(0 if valid else 1)
