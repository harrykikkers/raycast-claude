# Raycast-Claude Extension

This repo is to improve how I use Raycasts' command bar which is an adaptation of the macOS Spotlight with more features.
The goal is to be able to access Claude and start a chat super easily through Raycast.

Anthropic already has an extension for Raycast called Claude but an **API** key is required for it.
Raycast also has plans that include various AI models and extra features but this also costs money.

## Contents

- [`claude-bar/`](claude-bar/README.md) — the current solution: a Raycast extension that runs Claude through the
  Claude Code CLI on a Pro subscription, with streaming replies and follow-up questions.
- [`old-scripts/`](old-scripts/raycast-claude-scripts.md) — archived Raycast script commands, the first attempt.
  Superseded by `claude-bar/`.