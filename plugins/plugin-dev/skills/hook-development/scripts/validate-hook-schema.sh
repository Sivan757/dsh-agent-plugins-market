#!/bin/bash
# Hook Schema Validator
# Validates DSH hooks.json structure ({ "hooks": {...} } or bare event map)

set -euo pipefail

if [ $# -eq 0 ]; then
  echo "Usage: $0 <path/to/hooks.json>"
  echo ""
  echo "Validates hook configuration file for:"
  echo "  - Valid JSON syntax"
  echo "  - Wrapper ({ \"hooks\": {...} }) or bare event map"
  echo "  - All 10 DSH lifecycle events"
  echo "  - Tool-event matchers, command hooks, and timeouts"
  exit 1
fi

HOOKS_FILE="$1"

if ! command -v jq >/dev/null 2>&1; then
  echo "❌ Error: jq is required"
  exit 1
fi

if [ ! -f "$HOOKS_FILE" ]; then
  echo "❌ Error: File not found: $HOOKS_FILE"
  exit 1
fi

echo "🔍 Validating hooks configuration: $HOOKS_FILE"
echo ""

echo "Checking JSON syntax..."
if ! jq empty "$HOOKS_FILE" 2>/dev/null; then
  echo "❌ Invalid JSON syntax"
  exit 1
fi
if [ "$(jq -r 'type' "$HOOKS_FILE")" != "object" ]; then
  echo "❌ Root JSON value must be an object"
  exit 1
fi
echo "✅ Valid JSON"

# Support both { "hooks": {...} } wrapper and bare event map
if jq -e 'has("hooks")' "$HOOKS_FILE" >/dev/null; then
  if [ "$(jq -r '.hooks | type' "$HOOKS_FILE")" != "object" ]; then
    echo "❌ 'hooks' property must be an object"
    exit 1
  fi
  EVENT_MAP=$(jq -c '.hooks' "$HOOKS_FILE")
  echo "✅ Detected { \"hooks\": {...} } wrapper"
else
  EVENT_MAP=$(jq -c 'del(.disableAllHooks)' "$HOOKS_FILE")
  echo "✅ Detected bare event map"
fi

echo ""
echo "Checking events and hook groups..."

VALID_EVENTS=(
  "PreToolUse"
  "PostToolUse"
  "PostToolUseFailure"
  "SessionStart"
  "SessionEnd"
  "UserPromptSubmit"
  "Stop"
  "SubagentStart"
  "SubagentStop"
  "PreCompact"
)

TOOL_EVENTS=("PreToolUse" "PostToolUse" "PostToolUseFailure")

is_in_list() {
  local target="$1"
  shift
  for item in "$@"; do
    if [ "$item" = "$target" ]; then
      return 0
    fi
  done
  return 1
}

error_count=0
warning_count=0

while IFS= read -r event; do
  [ -z "$event" ] && continue

  if ! is_in_list "$event" "${VALID_EVENTS[@]}"; then
    echo "❌ Unsupported DSH hook event: $event (supported: ${VALID_EVENTS[*]})"
    error_count=$((error_count + 1))
    continue
  fi

  group_type=$(printf '%s' "$EVENT_MAP" | jq -r --arg e "$event" '.[$e] | type')
  if [ "$group_type" != "array" ]; then
    echo "❌ $event: Hook groups must be an array"
    error_count=$((error_count + 1))
    continue
  fi

  hook_count=$(printf '%s' "$EVENT_MAP" | jq -r --arg e "$event" '.[$e] | length')

  for ((i=0; i<hook_count; i++)); do
    matcher_present=$(printf '%s' "$EVENT_MAP" | jq -r --arg e "$event" --argjson i "$i" '.[$e][$i] | has("matcher")')
    matcher=$(printf '%s' "$EVENT_MAP" | jq -r --arg e "$event" --argjson i "$i" '.[$e][$i].matcher // empty')

    if is_in_list "$event" "${TOOL_EVENTS[@]}"; then
      if [ "$matcher_present" != "true" ] || [ -z "$matcher" ]; then
        echo "❌ $event[$i]: Missing 'matcher' field (required on tool events)"
        error_count=$((error_count + 1))
      fi
    elif [ "$event" = "Stop" ] || [ "$event" = "UserPromptSubmit" ]; then
      if [ -n "$matcher" ]; then
        echo "⚠️  $event[$i]: 'matcher' is ignored on $event"
        warning_count=$((warning_count + 1))
      fi
    fi

    hooks_type=$(printf '%s' "$EVENT_MAP" | jq -r --arg e "$event" --argjson i "$i" '.[$e][$i].hooks | type')
    if [ "$hooks_type" != "array" ]; then
      echo "❌ $event[$i]: Missing or non-array 'hooks' field"
      error_count=$((error_count + 1))
      continue
    fi

    hook_array_count=$(printf '%s' "$EVENT_MAP" | jq -r --arg e "$event" --argjson i "$i" '.[$e][$i].hooks | length')

    for ((j=0; j<hook_array_count; j++)); do
      hook_type=$(printf '%s' "$EVENT_MAP" | jq -r --arg e "$event" --argjson i "$i" --argjson j "$j" '.[$e][$i].hooks[$j].type // "command"')
      if [ "$hook_type" != "command" ]; then
        echo "❌ $event[$i].hooks[$j]: Unsupported type '$hook_type' (DSH supports 'command' hooks only)"
        error_count=$((error_count + 1))
        continue
      fi

      command=$(printf '%s' "$EVENT_MAP" | jq -r --arg e "$event" --argjson i "$i" --argjson j "$j" '.[$e][$i].hooks[$j].command // empty')
      if [ -z "$command" ]; then
        echo "❌ $event[$i].hooks[$j]: Command hook missing non-empty 'command' field"
        error_count=$((error_count + 1))
      else
        if [[ "$command" == /* ]] && [[ "$command" != *'${PLUGIN_ROOT}'* ]] && [[ "$command" != *'${CLAUDE_PLUGIN_ROOT}'* ]]; then
          echo "⚠️  $event[$i].hooks[$j]: Hardcoded absolute path detected. Consider using \${PLUGIN_ROOT}"
          warning_count=$((warning_count + 1))
        fi
      fi

      timeout=$(printf '%s' "$EVENT_MAP" | jq -r --arg e "$event" --argjson i "$i" --argjson j "$j" '.[$e][$i].hooks[$j].timeout // empty')
      if [ -n "$timeout" ]; then
        if ! [[ "$timeout" =~ ^[0-9]+([.][0-9]+)?$ ]] || [ "$(awk -v t="$timeout" 'BEGIN{print (t<=0)?1:0}')" -eq 1 ]; then
          echo "❌ $event[$i].hooks[$j]: Timeout must be a positive number"
          error_count=$((error_count + 1))
        elif [ "$(awk -v t="$timeout" 'BEGIN{print (t>600)?1:0}')" -eq 1 ]; then
          echo "⚠️  $event[$i].hooks[$j]: Timeout ${timeout}s is very high (recommended <= 600s)"
          warning_count=$((warning_count + 1))
        elif [ "$(awk -v t="$timeout" 'BEGIN{print (t<1.5)?1:0}')" -eq 1 ]; then
          echo "⚠️  $event[$i].hooks[$j]: Timeout ${timeout}s is very low"
          warning_count=$((warning_count + 1))
        fi
      fi
    done
  done
done < <(printf '%s' "$EVENT_MAP" | jq -r 'keys[]')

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
