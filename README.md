# Raycast-Claude Extension

Chat with Claude from Raycast's command bar, using a Claude Pro subscription through the Claude Code CLI.
No API key and no extra cost.

The goal is to start a Claude chat from Raycast (a Spotlight replacement for macOS with more features) as
easily as running a search. The existing Claude extension in the Raycast Store needs an **API** key, and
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
