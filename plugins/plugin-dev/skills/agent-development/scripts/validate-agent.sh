#!/bin/bash
# Agent File Validator
# Validates DSH agent markdown files for correct structure and content

set -euo pipefail

if [ $# -eq 0 ]; then
  echo "Usage: $0 <path/to/agent.md>"
  echo ""
  echo "Validates agent file for:"
  echo "  - YAML frontmatter structure"
  echo "  - Required fields (name, description)"
  echo "  - Optional routing (inherit, or provider + model pair) and reasoning_effort"
  echo "  - System prompt presence and length"
  exit 1
fi

AGENT_FILE="$1"

echo "🔍 Validating agent file: $AGENT_FILE"
echo ""

if [ ! -f "$AGENT_FILE" ]; then
  echo "❌ File not found: $AGENT_FILE"
  exit 1
fi
echo "✅ File exists"

FIRST_LINE=$(head -1 "$AGENT_FILE" | tr -d '\r')
if [ "$FIRST_LINE" != "---" ]; then
  echo "❌ File must start with YAML frontmatter (---)"
  exit 1
fi
echo "✅ Starts with frontmatter"

if ! tail -n +2 "$AGENT_FILE" | tr -d '\r' | grep -q '^---[[:space:]]*$'; then
  echo "❌ Frontmatter not closed (missing second ---)"
  exit 1
fi
echo "✅ Frontmatter properly closed"

# Extract ONLY the opening YAML frontmatter block (stop at closing ---)
FRONTMATTER=$(tr -d '\r' < "$AGENT_FILE" | awk 'NR==1 && $0=="---" {in_fm=1; next} in_fm && $0~/^---[[:space:]]*$/ {exit} in_fm {print}')
SYSTEM_PROMPT=$(tr -d '\r' < "$AGENT_FILE" | awk 'BEGIN{c=0} $0~/^---[[:space:]]*$/{c++; next} c>=2 {print}')

echo ""
echo "Checking fields..."

error_count=0
warning_count=0

# Check name field (required, lowercase kebab-case, 3-50 chars)
NAME=$(printf '%s\n' "$FRONTMATTER" | grep '^name:' | head -1 | sed 's/^name:[[:space:]]*//' | sed 's/^"\(.*\)"$/\1/; s/^'\''\(.*\)'\''$/\1/' || true)

if [ -z "$NAME" ]; then
  echo "❌ Missing required field: name"
  error_count=$((error_count + 1))
else
  echo "✅ name: $NAME"

  if ! [[ "$NAME" =~ ^[a-z0-9][a-z0-9-]*[a-z0-9]$ ]]; then
    echo "❌ name must be lowercase kebab-case (a-z, 0-9, hyphens; start/end alphanumeric)"
    error_count=$((error_count + 1))
  fi

  name_length=${#NAME}
  if [ "$name_length" -lt 3 ]; then
    echo "❌ name too short (minimum 3 characters)"
    error_count=$((error_count + 1))
  elif [ "$name_length" -gt 50 ]; then
    echo "❌ name too long (maximum 50 characters)"
    error_count=$((error_count + 1))
  fi

  if [[ "$NAME" =~ ^(helper|assistant|agent|tool)$ ]]; then
    echo "⚠️  name is too generic: $NAME"
    warning_count=$((warning_count + 1))
  fi
fi

# Check description field (supports single-line and YAML multiline | / > blocks)
DESCRIPTION=$(printf '%s\n' "$FRONTMATTER" | awk '
  /^description:[[:space:]]*/ {
    val = $0
    sub(/^description:[[:space:]]*/, "", val)
    if (val ~ /^[\|>][-+]?$/) {
      in_desc = 1
      next
    } else {
      gsub(/^["'\'']|["'\'']$/, "", val)
      print val
      exit
    }
  }
  in_desc {
    if ($0 ~ /^[[:space:]]+/ || $0 ~ /^$/) {
      line = $0
      sub(/^[[:space:]]+/, "", line)
      if (line != "") {
        out = (out == "" ? line : out "\n" line)
      }
      next
    }
    exit
  }
  END { if (in_desc && out != "") print out }
' || true)

if [ -z "$DESCRIPTION" ]; then
  echo "❌ Missing required field: description"
  error_count=$((error_count + 1))
else
  desc_length=${#DESCRIPTION}
  echo "✅ description: ${desc_length} characters"

  if [ "$desc_length" -lt 10 ]; then
    echo "⚠️  description too short (minimum 10 characters recommended)"
    warning_count=$((warning_count + 1))
  elif [ "$desc_length" -gt 5000 ]; then
    echo "⚠️  description very long (over 5000 characters)"
    warning_count=$((warning_count + 1))
  fi
fi

# Check optional model / provider routing
MODEL=$(printf '%s\n' "$FRONTMATTER" | grep '^model:' | head -1 | sed 's/^model:[[:space:]]*//' | sed 's/^"\(.*\)"$/\1/; s/^'\''\(.*\)'\''$/\1/' || true)
PROVIDER=$(printf '%s\n' "$FRONTMATTER" | grep '^provider:' | head -1 | sed 's/^provider:[[:space:]]*//' | sed 's/^"\(.*\)"$/\1/; s/^'\''\(.*\)'\''$/\1/' || true)

if [ -z "$MODEL" ] && [ -z "$PROVIDER" ]; then
  echo "💡 model/provider: omitted (inherits parent session route)"
elif [ "$MODEL" = "inherit" ]; then
  if [ -n "$PROVIDER" ]; then
    echo "❌ model: inherit cannot specify provider ($PROVIDER)"
    error_count=$((error_count + 1))
  else
    echo "✅ model: inherit (inherits parent session route)"
  fi
elif [ -n "$PROVIDER" ] && [ -n "$MODEL" ]; then
  echo "✅ route: provider=$PROVIDER, model=$MODEL"
else
  echo "⚠️  Partial routing (${PROVIDER:+provider=$PROVIDER }${MODEL:+model=$MODEL}): DSH routes only with an exact provider + model pair; otherwise inherits parent"
  warning_count=$((warning_count + 1))
fi

# Check optional tools (preserved in metadata, not enforced by DSH runtime)
TOOLS=$(printf '%s\n' "$FRONTMATTER" | grep '^tools:' | head -1 | sed 's/^tools:[[:space:]]*//' || true)
if [ -n "$TOOLS" ]; then
  echo "💡 tools: $TOOLS (note: preserved in frontmatter; DSH does not enforce tools/disallowedTools)"
fi

# Check system prompt
echo ""
echo "Checking system prompt..."

if [ -z "$SYSTEM_PROMPT" ]; then
  echo "❌ System prompt is empty"
  error_count=$((error_count + 1))
else
  prompt_length=${#SYSTEM_PROMPT}
  echo "✅ System prompt: $prompt_length characters"

  if [ "$prompt_length" -lt 20 ]; then
    echo "❌ System prompt too short (minimum 20 characters)"
    error_count=$((error_count + 1))
  elif [ "$prompt_length" -gt 10000 ]; then
    echo "⚠️  System prompt very long (over 10,000 characters)"
    warning_count=$((warning_count + 1))
  fi

  if ! printf '%s\n' "$SYSTEM_PROMPT" | grep -qE 'You are|You will|Your'; then
    echo "⚠️  System prompt should use second person (You are..., You will...)"
    warning_count=$((warning_count + 1))
  fi

  if ! printf '%s\n' "$SYSTEM_PROMPT" | grep -qiE 'responsibilities|process|steps|role'; then
    echo "💡 Consider adding clear responsibilities or process steps"
  fi

  if ! printf '%s\n' "$SYSTEM_PROMPT" | grep -qi 'output'; then
    echo "💡 Consider defining output format expectations"
  fi
fi

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"

if [ "$error_count" -eq 0 ] && [ "$warning_count" -eq 0 ]; then
  echo "✅ All checks passed!"
  exit 0
elif [ "$error_count" -eq 0 ]; then
  echo "⚠️  Validation passed with $warning_count warning(s)"
  exit 0
else
  echo "❌ Validation failed with $error_count error(s) and $warning_count warning(s)"
  exit 1
fi
