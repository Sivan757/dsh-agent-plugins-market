#!/bin/bash
# Example hook that reads plugin settings from .agents/my-plugin.local.md
# Demonstrates the complete pattern for settings-driven hook behavior

set -euo pipefail

PROJECT_DIR="${CLAUDE_PROJECT_DIR:-.}"
SETTINGS_FILE="$PROJECT_DIR/.agents/my-plugin.local.md"

if [[ ! -f "$SETTINGS_FILE" ]]; then
  exit 0
fi

# Extract ONLY the opening YAML frontmatter block (stop at second ---)
FRONTMATTER=$(tr -d '\r' < "$SETTINGS_FILE" | awk 'NR==1 && $0=="---" {in_fm=1; next} in_fm && $0~/^---[[:space:]]*$/ {exit} in_fm {print}')
if [[ -z "$FRONTMATTER" ]]; then
  exit 0
fi

ENABLED=$(printf '%s\n' "$FRONTMATTER" | grep '^enabled:' | head -1 | sed 's/^enabled:[[:space:]]*//' | sed 's/^"\(.*\)"$/\1/; s/^'\''\(.*\)'\''$/\1/' || true)
STRICT_MODE=$(printf '%s\n' "$FRONTMATTER" | grep '^strict_mode:' | head -1 | sed 's/^strict_mode:[[:space:]]*//' | sed 's/^"\(.*\)"$/\1/; s/^'\''\(.*\)'\''$/\1/' || true)
MAX_SIZE=$(printf '%s\n' "$FRONTMATTER" | grep '^max_file_size:' | head -1 | sed 's/^max_file_size:[[:space:]]*//' || true)

if [[ "$ENABLED" != "true" ]]; then
  exit 0
fi

input=$(cat)
file_path=$(printf '%s' "$input" | jq -r '.tool_input.file_path // empty')

if [[ "$STRICT_MODE" == "true" ]]; then
  if [[ "$file_path" == *".."* ]]; then
    jq -n '{hookSpecificOutput: {hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: "Path traversal blocked (strict mode)"}}'
    exit 0
  fi

  if [[ "$file_path" == *".env"* ]] || [[ "$file_path" == *"secret"* ]]; then
    jq -n '{hookSpecificOutput: {hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: "Sensitive file blocked (strict mode)"}}'
    exit 0
  fi
else
  if [[ "$file_path" == "/etc/"* ]] || [[ "$file_path" == "/sys/"* ]]; then
    jq -n '{hookSpecificOutput: {hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: "System path blocked"}}'
    exit 0
  fi
fi

if [[ -n "$MAX_SIZE" ]] && [[ "$MAX_SIZE" =~ ^[0-9]+$ ]]; then
  content=$(printf '%s' "$input" | jq -r '.tool_input.content // empty')
  content_size=${#content}

  if [[ "$content_size" -gt "$MAX_SIZE" ]]; then
    jq -n --arg max "$MAX_SIZE" \
      '{hookSpecificOutput: {hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: ("File exceeds configured max size: " + $max + " bytes")}}'
    exit 0
  fi
fi

exit 0
