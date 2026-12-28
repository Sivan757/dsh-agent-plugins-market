#!/bin/bash
# Example PreToolUse hook for validating write/edit/apply_patch operations
# Matchers in hooks.json: "write|edit|apply_patch"

set -euo pipefail

input=$(cat)
file_path=$(printf '%s' "$input" | jq -r '.tool_input.file_path // empty')

if [ -z "$file_path" ]; then
  echo '{"continue": true}'
  exit 0
fi

# Check for path traversal
if [[ "$file_path" == *".."* ]]; then
  jq -n --arg path "$file_path" \
    '{hookSpecificOutput: {hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: ("Path traversal detected in: " + $path)}}'
  exit 0
fi

# Check for system directories
if [[ "$file_path" == /etc/* ]] || [[ "$file_path" == /sys/* ]] || [[ "$file_path" == /usr/* ]]; then
  jq -n --arg path "$file_path" \
    '{hookSpecificOutput: {hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: ("Cannot write to system directory: " + $path)}}'
  exit 0
fi

# Check for sensitive files
if [[ "$file_path" == *.env ]] || [[ "$file_path" == *secret* ]] || [[ "$file_path" == *credentials* ]]; then
  jq -n --arg path "$file_path" \
    '{hookSpecificOutput: {hookEventName: "PreToolUse", permissionDecision: "ask", permissionDecisionReason: ("Writing to potentially sensitive file: " + $path)}}'
  exit 0
fi

exit 0
