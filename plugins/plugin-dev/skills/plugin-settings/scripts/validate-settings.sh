#!/bin/bash
# Settings File Validator
# Validates .agents/<plugin>.local.md structure

set -euo pipefail

if [ $# -eq 0 ]; then
  echo "Usage: $0 <path/to/settings.local.md>"
  echo ""
  echo "Validates plugin settings file for:"
  echo "  - File existence and readability"
  echo "  - Opening YAML frontmatter structure"
  echo "  - Required --- delimiters"
  echo "  - Field format"
  echo ""
  echo "Example: $0 .agents/my-plugin.local.md"
  exit 1
fi

SETTINGS_FILE="$1"

echo "🔍 Validating settings file: $SETTINGS_FILE"
echo ""

if [ ! -f "$SETTINGS_FILE" ]; then
  echo "❌ File not found: $SETTINGS_FILE"
  exit 1
fi
echo "✅ File exists"

if [ ! -r "$SETTINGS_FILE" ]; then
  echo "❌ File is not readable"
  exit 1
fi
echo "✅ File is readable"

FIRST_LINE=$(head -1 "$SETTINGS_FILE" | tr -d '\r')
if [ "$FIRST_LINE" != "---" ]; then
  echo "❌ Invalid frontmatter: file must start with '---'"
  exit 1
fi

if ! tail -n +2 "$SETTINGS_FILE" | tr -d '\r' | grep -q '^---[[:space:]]*$'; then
  echo "❌ Invalid frontmatter: missing closing '---' marker"
  exit 1
fi
echo "✅ Frontmatter markers present"

# Extract ONLY the opening YAML frontmatter block (stop at second ---)
FRONTMATTER=$(tr -d '\r' < "$SETTINGS_FILE" | awk 'NR==1 && $0=="---" {in_fm=1; next} in_fm && $0~/^---[[:space:]]*$/ {exit} in_fm {print}')

if [ -z "$FRONTMATTER" ]; then
  echo "❌ Empty frontmatter (nothing between --- markers)"
  exit 1
fi
echo "✅ Frontmatter not empty"

if ! printf '%s\n' "$FRONTMATTER" | grep -q ':'; then
  echo "⚠️  Warning: Frontmatter has no key:value pairs"
fi

echo ""
echo "Detected fields:"
(printf '%s\n' "$FRONTMATTER" | grep '^[a-zA-Z0-9_-][a-zA-Z0-9_-]*:' || true) | while IFS=':' read -r key value; do
  echo "  - $key: ${value:0:50}"
done

for field in enabled strict_mode; do
  VALUE=$(printf '%s\n' "$FRONTMATTER" | grep "^${field}:" | head -1 | sed "s/^${field}:[[:space:]]*//" || true)
  if [ -n "$VALUE" ]; then
    if [ "$VALUE" != "true" ] && [ "$VALUE" != "false" ]; then
      echo "⚠️  Field '$field' should be boolean (true/false), got: $VALUE"
    fi
  fi
done

BODY=$(tr -d '\r' < "$SETTINGS_FILE" | awk 'BEGIN{c=0} $0~/^---[[:space:]]*$/{c++; next} c>=2 {print}')

echo ""
if [ -n "$BODY" ]; then
  BODY_LINES=$(printf '%s\n' "$BODY" | wc -l | tr -d ' ')
  echo "✅ Markdown body present ($BODY_LINES lines)"
else
  echo "⚠️  No markdown body (frontmatter only)"
fi

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "✅ Settings file structure is valid"
echo ""
echo "Note: .agents/<plugin>.local.md is a plugin-local pattern (read by plugin hooks/commands), not a built-in host settings seam."
exit 0
