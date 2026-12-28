#!/bin/bash
# Hook Testing Helper
# Tests a DSH command hook with sample JSON input and keeps stdout/stderr separate

set -euo pipefail

show_usage() {
  echo "Usage: $0 [options] <hook-script> <test-input.json>"
  echo ""
  echo "Options:"
  echo "  -h, --help      Show this help message"
  echo "  -v, --verbose   Show detailed execution information"
  echo "  -t, --timeout N Set timeout in seconds (default: 60)"
  echo ""
  echo "Examples:"
  echo "  $0 validate-bash.sh test-input.json"
  echo "  $0 -v -t 30 validate-write.sh write-input.json"
  echo ""
  echo "Creates sample test input with:"
  echo "  $0 --create-sample <event-type>"
  exit 0
}

create_sample() {
  event_type="$1"

  case "$event_type" in
    PreToolUse)
      cat <<'EOF'
{
  "session_id": "test-session",
  "cwd": "/tmp/test-project",
  "hook_event_name": "PreToolUse",
  "tool_name": "write",
  "tool_use_id": "call_1",
  "tool_input": {
    "file_path": "/tmp/test.txt",
    "content": "Test content"
  }
}
EOF
      ;;
    PostToolUse)
      cat <<'EOF'
{
  "session_id": "test-session",
  "cwd": "/tmp/test-project",
  "hook_event_name": "PostToolUse",
  "tool_name": "bash",
  "tool_use_id": "call_2",
  "tool_input": {
    "command": "echo ok"
  },
  "tool_response": "ok"
}
EOF
      ;;
    PostToolUseFailure)
      cat <<'EOF'
{
  "session_id": "test-session",
  "cwd": "/tmp/test-project",
  "hook_event_name": "PostToolUseFailure",
  "tool_name": "bash",
  "tool_use_id": "call_3",
  "tool_input": {
    "command": "false"
  },
  "error": "Command exited with status 1"
}
EOF
      ;;
    Stop)
      cat <<'EOF'
{
  "session_id": "test-session",
  "cwd": "/tmp/test-project",
  "hook_event_name": "Stop",
  "stop_hook_active": false
}
EOF
      ;;
    SubagentStart|SubagentStop)
      cat <<EOF
{
  "session_id": "test-session",
  "cwd": "/tmp/test-project",
  "hook_event_name": "$event_type",
  "agent_id": "subagent_1",
  "agent_type": "general-purpose"
}
EOF
      ;;
    UserPromptSubmit)
      cat <<'EOF'
{
  "session_id": "test-session",
  "cwd": "/tmp/test-project",
  "hook_event_name": "UserPromptSubmit",
  "prompt": "Test user prompt"
}
EOF
      ;;
    SessionStart)
      cat <<'EOF'
{
  "session_id": "test-session",
  "cwd": "/tmp/test-project",
  "hook_event_name": "SessionStart",
  "source": "startup"
}
EOF
      ;;
    SessionEnd)
      cat <<'EOF'
{
  "session_id": "test-session",
  "cwd": "/tmp/test-project",
  "hook_event_name": "SessionEnd",
  "reason": "other"
}
EOF
      ;;
    PreCompact)
      cat <<'EOF'
{
  "session_id": "test-session",
  "cwd": "/tmp/test-project",
  "hook_event_name": "PreCompact",
  "trigger": "auto",
  "custom_instructions": ""
}
EOF
      ;;
    *)
      echo "Unknown event type: $event_type" >&2
      echo "Valid types: PreToolUse, PostToolUse, PostToolUseFailure, UserPromptSubmit, Stop, SubagentStart, SubagentStop, SessionStart, SessionEnd, PreCompact" >&2
      exit 1
      ;;
  esac
}

run_with_timeout() {
  local seconds="$1"
  local input_file="$2"
  local stdout_file="$3"
  local stderr_file="$4"
  shift 4

  if command -v timeout >/dev/null 2>&1; then
    timeout "$seconds" "$@" < "$input_file" > "$stdout_file" 2> "$stderr_file"
    return $?
  elif command -v gtimeout >/dev/null 2>&1; then
    gtimeout "$seconds" "$@" < "$input_file" > "$stdout_file" 2> "$stderr_file"
    return $?
  elif command -v python3 >/dev/null 2>&1; then
    python3 -c '
import subprocess, sys
timeout_s, inp, out_p, err_p = int(sys.argv[1]), sys.argv[2], sys.argv[3], sys.argv[4]
cmd = sys.argv[5:]
with open(inp, "rb") as fin, open(out_p, "wb") as fout, open(err_p, "wb") as ferr:
    try:
        proc = subprocess.run(cmd, stdin=fin, stdout=fout, stderr=ferr, timeout=timeout_s)
        sys.exit(proc.returncode)
    except subprocess.TimeoutExpired:
        sys.exit(124)
' "$seconds" "$input_file" "$stdout_file" "$stderr_file" "$@"
    return $?
  else
    "$@" < "$input_file" > "$stdout_file" 2> "$stderr_file"
    return $?
  fi
}

VERBOSE=false
TIMEOUT=60

while [ $# -gt 0 ]; do
  case "$1" in
    -h|--help)
      show_usage
      ;;
    -v|--verbose)
      VERBOSE=true
      shift
      ;;
    -t|--timeout)
      TIMEOUT="$2"
      shift 2
      ;;
    --create-sample)
      if [ $# -lt 2 ]; then
        echo "Error: --create-sample requires an event type" >&2
        exit 1
      fi
      create_sample "$2"
      exit 0
      ;;
    *)
      break
      ;;
  esac
done

if [ $# -ne 2 ]; then
  echo "Error: Missing required arguments" >&2
  echo ""
  show_usage
fi

HOOK_SCRIPT="$1"
TEST_INPUT="$2"

if ! command -v jq >/dev/null 2>&1; then
  echo "❌ Error: jq is required" >&2
  exit 1
fi

if [ ! -f "$HOOK_SCRIPT" ]; then
  echo "❌ Error: Hook script not found: $HOOK_SCRIPT" >&2
  exit 1
fi

if [ -x "$HOOK_SCRIPT" ]; then
  CMD=("$HOOK_SCRIPT")
else
  echo "⚠️  Warning: Hook script is not executable. Running with bash..."
  CMD=(bash "$HOOK_SCRIPT")
fi

if [ ! -f "$TEST_INPUT" ]; then
  echo "❌ Error: Test input not found: $TEST_INPUT" >&2
  exit 1
fi

if ! jq empty "$TEST_INPUT" 2>/dev/null; then
  echo "❌ Error: Test input is not valid JSON" >&2
  exit 1
fi

echo "🧪 Testing hook: $HOOK_SCRIPT"
echo "📥 Input: $TEST_INPUT"
echo ""

if [ "$VERBOSE" = true ]; then
  echo "Input JSON:"
  jq . "$TEST_INPUT"
  echo ""
fi

export CLAUDE_PROJECT_DIR="${CLAUDE_PROJECT_DIR:-/tmp/test-project}"
export CLAUDE_PLUGIN_ROOT="${CLAUDE_PLUGIN_ROOT:-$(pwd)}"
export CLAUDE_PLUGIN_DATA="${CLAUDE_PLUGIN_DATA:-/tmp/test-plugin-data-$$}"

if [ "$VERBOSE" = true ]; then
  echo "Environment:"
  echo "  CLAUDE_PROJECT_DIR=$CLAUDE_PROJECT_DIR"
  echo "  CLAUDE_PLUGIN_ROOT=$CLAUDE_PLUGIN_ROOT"
  echo "  CLAUDE_PLUGIN_DATA=$CLAUDE_PLUGIN_DATA"
  echo ""
fi

stdout_file=$(mktemp)
stderr_file=$(mktemp)
trap 'rm -f "$stdout_file" "$stderr_file"' EXIT

echo "▶️  Running hook (timeout: ${TIMEOUT}s)..."
echo ""

start_time=$(date +%s)
set +e
run_with_timeout "$TIMEOUT" "$TEST_INPUT" "$stdout_file" "$stderr_file" "${CMD[@]}"
exit_code=$?
set -e
end_time=$(date +%s)
duration=$((end_time - start_time))

stdout_content=$(cat "$stdout_file")
stderr_content=$(cat "$stderr_file")

echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "Results:"
echo ""
echo "Exit Code: $exit_code"
echo "Duration: ${duration}s"
echo ""

case $exit_code in
  0)
    echo "✅ Hook approved/succeeded"
    ;;
  2)
    echo "🚫 Hook blocked/denied"
    ;;
  124)
    echo "⏱️  Hook timed out after ${TIMEOUT}s"
    ;;
  *)
    echo "⚠️  Hook returned unexpected exit code: $exit_code"
    ;;
esac

echo ""
echo "Stdout:"
if [ -n "$stdout_content" ]; then
  printf '%s\n' "$stdout_content"
  echo ""
  if printf '%s\n' "$stdout_content" | jq empty 2>/dev/null; then
    echo "Parsed stdout JSON:"
    printf '%s\n' "$stdout_content" | jq .
  fi
else
  echo "(empty)"
fi

if [ -n "$stderr_content" ]; then
  echo ""
  echo "Stderr:"
  printf '%s\n' "$stderr_content"
fi

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"

if [ "$exit_code" -eq 0 ] || [ "$exit_code" -eq 2 ]; then
  echo "✅ Test completed successfully"
  exit 0
else
  echo "❌ Test failed"
  exit 1
fi
