#!/bin/bash
# Example SessionStart hook for loading project context into the session
# Plain stdout on SessionStart is injected into session context by DSH.

set -euo pipefail

PROJECT_DIR="${CLAUDE_PROJECT_DIR:-$(pwd)}"
cd "$PROJECT_DIR" || exit 1

echo "Project context ($PROJECT_DIR):"

if [ -f "package.json" ]; then
  echo "- Stack: Node.js"
  [ -f "tsconfig.json" ] && echo "- Language: TypeScript"
elif [ -f "Cargo.toml" ]; then
  echo "- Stack: Rust"
elif [ -f "go.mod" ]; then
  echo "- Stack: Go"
elif [ -f "pyproject.toml" ] || [ -f "setup.py" ]; then
  echo "- Stack: Python"
elif [ -f "pom.xml" ]; then
  echo "- Stack: Java (Maven)"
elif [ -f "build.gradle" ] || [ -f "build.gradle.kts" ]; then
  echo "- Stack: Java/Kotlin (Gradle)"
else
  echo "- Stack: Unknown"
fi

if [ -d ".github/workflows" ] || [ -f ".gitlab-ci.yml" ] || [ -f ".circleci/config.yml" ]; then
  echo "- CI: configured"
fi

exit 0
