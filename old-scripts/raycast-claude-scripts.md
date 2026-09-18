# Raycast Script Command

> **Superseded by [`claude-bar/`](../claude-bar/README.md)**, a Raycast extension that adds
> streaming replies, a visible conversation, and markdown rendering. These scripts are kept
> for reference only.

## How it works

Raycast scans folders you register and turns any executable script into a searchable
command. Configuration lives in comment headers at the top of the file. Set
`@raycast.mode` to `fullOutput` and Raycast renders whatever the script prints to
stdout in a result panel.

So the script's entire job is: take the typed text, pass it to `claude -p`, print the reply.

## The command underneath

```
claude -p "your question" --output-format json --restricted --disable-slash-commands
```

- `--restricted` — removes the tools that run code (Bash, REPL and similar) and WebFetch, and
  confines the file tools to the working directory. It does not make it a pure chat: Read,
  Write, Edit, Glob, Grep, WebSearch and Task are still available.
- `--disable-slash-commands` — skips skill loading.
- `--output-format json` — reply text lands in `.result`, plus `.session_id` and `.is_error`.

Verified field names, not guessed.

## The script

The working copies are `old-scripts/ask-claude.sh` and `old-scripts/followup-claude.sh`.

`cd /tmp` matters: run from a repo and the CLI picks up that project's `CLAUDE.md` and
config, which is slower and pollutes the answer with project context.

## Follow-up turns

A second script, same headers but titled `Follow Up Claude`, reusing the stored ID:

```bash
SESSION=$(cat "$HOME/.cache/raycast-claude-session")
OUT=$("$CLAUDE" -p "$1" --resume "$SESSION" \
  --output-format json --restricted --disable-slash-commands 2>&1)
echo "$OUT" | jq -r '.result'
```

## Wiring it up

1. Raycast → Settings → Extensions → **Scripts** → add the `old-scripts/` folder from your clone
2. Find "Ask Claude" in Raycast, open the **Actions** menu, assign an alias (e.g. `c`)
   and/or a dedicated hotkey

## What was achieved

Hotkey → type → answer, billed to Pro subscription, no API credits needed.

## Limits/Drawbacks experienced

- **Slow / No streaming.** Raycast renders output only after the script exits, so it's a spinner
  for a few seconds then the whole reply at once.
- **No visible history.** The session file is a single slot — one conversation, invisible.
  Starting a new topic means the old context silently carries over until you overwrite it.
  So if something is typed an answer is given and then if I reply that original answer disappears from my view.
- **Two commands** for what is conceptually one chat.
