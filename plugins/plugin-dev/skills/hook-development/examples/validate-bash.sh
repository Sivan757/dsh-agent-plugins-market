#!/bin/bash
# Example PreToolUse hook for validating bash commands
# Matchers in hooks.json: "bash"

set -euo pipefail

input=$(cat)
command=$(printf '%s' "$input" | jq -r '.tool_input.command // empty')

if [ -z "$command" ]; then
  echo '{"continue": true}'
  exit 0
fi

# Quick approval for read-only commands (POSIX ERE: [[:space:]], not \s)
if [[ "$command" =~ ^(ls|pwd|echo|date|whoami)([[:space:]]|$) ]]; then
  exit 0
fi

# Block destructive operations
if [[ "$command" == *"rm -rf"* ]] || [[ "$command" == *"rm -fr"* ]]; then
  jq -n --arg reason "Dangerous command detected: rm -rf" \
    '{hookSpecificOutput: {hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: $reason}}'
  exit 0
fi

if [[ "$command" == *"dd if="* ]] || [[ "$command" == *"mkfs"* ]] || [[ "$command" == *"> /dev/"* ]]; then
  jq -n --arg reason "Dangerous system operation detected" \
    '{hookSpecificOutput: {hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: $reason}}'
  exit 0
fi

# Ask confirmation for privilege escalation
if [[ "$command" =~ ^(sudo|su)([[:space:]]|$) ]]; then
  jq -n --arg reason "Command requires elevated privileges" \
    '{hookSpecificOutput: {hookEventName: "PreToolUse", permissionDecision: "ask", permissionDecisionReason: $reason}}'
  exit 0
fi

exit 0
