# Raycast-Claude Extension

Chat with Claude from Raycast's command bar, using a Claude Pro subscription through the Claude Code CLI.
No API key needed, as long as the CLI is logged in with claude.ai and `ANTHROPIC_API_KEY` isn't
set (see [Billing](claude-bar/README.md#billing)).

Start a Claude chat from Raycast as
easy as possible for quick answers. The existing Claude extension in the Raycast Store needs an **API** key, and
Raycast's own AI features need a paid Raycast plan.

## Quick start

Requires Raycast, Node.js 22.22.2 or later, and the Claude Code CLI at `~/.local/bin/claude`, logged in with
a claude.ai account.

```bash
cd claude-bar
npm install
npm run dev
```

Once **Ask Claude** appears in Raycast, stop `npm run dev` with Ctrl+C. The installed copy stays. See
[`claude-bar/README.md`](claude-bar/README.md) for hotkey setup, usage, and troubleshooting.

## Contents

- [`claude-bar/`](claude-bar/README.md): the current solution. A Raycast extension that runs Claude through the
  Claude Code CLI on a Pro subscription, with streaming replies and follow-up questions.
- [`old-scripts/`](old-scripts/raycast-claude-scripts.md): archived Raycast script commands from the first
  attempt. Superseded by `claude-bar/`.
