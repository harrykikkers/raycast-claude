#!/bin/bash

# @raycast.schemaVersion 1
# @raycast.title Ask Claude
# @raycast.mode fullOutput
# @raycast.packageName Claude
# @raycast.icon 💬
# @raycast.argument1 { "type": "text", "placeholder": "Ask anything" }
# @raycast.description Start a new Claude conversation

# Absolute paths: Raycast runs scripts with a minimal PATH.
CLAUDE="$HOME/.local/bin/claude"
JQ="/usr/bin/jq"
SESSION_FILE="$HOME/.cache/raycast-claude-session"

mkdir -p "$(dirname "$SESSION_FILE")"

# Run from /tmp so the CLI does not pick up a project's CLAUDE.md or config.
cd /tmp || exit 1

if ! OUT=$("$CLAUDE" -p "$1" \
      --output-format json \
      --restricted \
      --disable-slash-commands 2>&1); then
  echo "Claude failed:"
  echo "$OUT"
  exit 1
fi

if [ "$(echo "$OUT" | "$JQ" -r '.is_error')" = "true" ]; then
  echo "Claude returned an error:"
  echo "$OUT" | "$JQ" -r '.result'
  exit 1
fi

echo "$OUT" | "$JQ" -r '.session_id' > "$SESSION_FILE"
echo "$OUT" | "$JQ" -r '.result'
