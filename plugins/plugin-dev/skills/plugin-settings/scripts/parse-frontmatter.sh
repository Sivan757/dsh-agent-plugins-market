#!/bin/bash
# Frontmatter Parser Utility
# Extracts opening YAML frontmatter from .local.md files

set -euo pipefail

show_usage() {
  echo "Usage: $0 <settings-file.md> [field-name]"
  echo ""
  echo "Examples:"
  echo "  # Show all frontmatter"
  echo "  $0 .agents/my-plugin.local.md"
  echo ""
  echo "  # Extract specific field"
  echo "  $0 .agents/my-plugin.local.md enabled"
  echo ""
  echo "  # Extract and use in script"
  echo "  ENABLED=\$($0 .agents/my-plugin.local.md enabled)"
  exit 0
}

if [ $# -eq 0 ] || [ "$1" = "-h" ] || [ "$1" = "--help" ]; then
  show_usage
fi

FILE="$1"
FIELD="${2:-}"

if [ ! -f "$FILE" ]; then
  echo "Error: File not found: $FILE" >&2
  exit 1
fi

# Extract ONLY the opening YAML frontmatter block (stop at second ---)
FRONTMATTER=$(tr -d '\r' < "$FILE" | awk 'NR==1 && $0=="---" {in_fm=1; next} in_fm && $0~/^---[[:space:]]*$/ {found=1; exit} in_fm {print} END {if (!found) exit 2}' || true)

if [ -z "$FRONTMATTER" ]; then
  echo "Error: No valid frontmatter found in $FILE" >&2
  exit 1
fi

if [ -z "$FIELD" ]; then
  printf '%s\n' "$FRONTMATTER"
  exit 0
fi

# Extract specific field safely under set -euo pipefail
VALUE=$(printf '%s\n' "$FRONTMATTER" | grep "^${FIELD}:" | head -1 | sed "s/^${FIELD}:[[:space:]]*//" | sed 's/^"\(.*\)"$/\1/; s/^'\''\(.*\)'\''$/\1/' || true)

if [ -z "$VALUE" ]; then
  echo "Error: Field '$FIELD' not found in frontmatter" >&2
  exit 1
fi

printf '%s\n' "$VALUE"
exit 0
