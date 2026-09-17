#!/bin/bash

# @raycast.schemaVersion 1
# @raycast.title Follow Up Claude
# @raycast.mode fullOutput
# @raycast.packageName Claude
# @raycast.icon 💬
# @raycast.argument1 { "type": "text", "placeholder": "Follow up" }
# @raycast.description Continue the last Claude conversation

CLAUDE="$HOME/.local/bin/claude"
JQ="/usr/bin/jq"
SESSION_FILE="$HOME/.cache/raycast-claude-session"

if [ ! -s "$SESSION_FILE" ]; then
  echo "No conversation yet. Run \"Ask Claude\" first."
  exit 1
fi

SESSION=$(cat "$SESSION_FILE")

cd /tmp || exit 1

if ! OUT=$("$CLAUDE" -p "$1" \
      --resume "$SESSION" \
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
