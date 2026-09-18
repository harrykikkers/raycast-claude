# Claude Bar

A Spotlight-style Claude chat for Raycast that runs on a Claude Pro subscription (Max should work) through
the Claude Code CLI. No API key needed, as long as the CLI uses your claude.ai login (see
[Billing](#billing)).

The CLI is the backend. The extension replaces the UI: replies stream in as they are
generated, follow-up questions keep the conversation's context, and replies render as
markdown.

## Requirements

- macOS with [Raycast](https://www.raycast.com)
- Claude Code CLI at `~/.local/bin/claude`, logged in with a claude.ai account
  (`claude auth status` should show `"authMethod": "claude.ai"`)
- Node.js 22.22.2 or later

No `.env` file is needed. The CLI reads its login from the macOS Keychain.

## Billing

Messages count against your subscription's usage limits, the same allowance as claude.ai and Claude Code.

If `ANTHROPIC_API_KEY` is set where the CLI can see it, the CLI may use that key instead of your claude.ai
login, and every message is then billed per token to the key's Console account. The extension passes Raycast's
environment to the CLI and doesn't check which login is in use. After adding an API key anywhere on your Mac, be sure that this is using your subscription and not an API_KEY.

## Install

```bash
cd claude-bar
npm install
npm run dev
```

`npm run dev` builds the extension and installs a copy into Raycast
(`~/.config/raycast/extensions/claude-bar/`). Once **Ask Claude** appears in Raycast, stop
it with Ctrl+C. The installed copy stays, and because Raycast starts at login, the command
is available whenever Raycast is running.

Then assign a hotkey: Raycast Settings → Extensions → Claude Bar → Ask Claude → Record Hotkey.

After changing the code, run `npm run dev` once more to update the installed copy.
`npm run build` only checks that it compiles.

## Usage

Type in the search bar and press Enter. Each message appears in the list, newest first,
with the reply shown as markdown in the detail pane.

| Action | Shortcut |
|---|---|
| Send | Enter |
| Stop streaming | ⌘. |
| Copy reply | ⌘⇧C |
| New chat | ⌘N |

Every time the bar opens it starts a fresh chat. The extension itself saves nothing: its view
of the conversation lives only in memory and is gone when Raycast closes the command. The CLI,
however, does save a transcript of every session to `~/.claude/projects/<temp-dir-slug>/` as
a `.jsonl` file (the slug is the temp directory's real path with every non-alphanumeric
character replaced by `-`). That is what `--resume` reads to continue a conversation. Claude
Code prunes old transcripts after `cleanupPeriodDays` (default 30), but `--restricted` ignores
user, project and local settings files, so a `cleanupPeriodDays` set in one of those does not
apply to these runs.

## How it works

```
src/
  claude.ts   starts the CLI and parses its streamed output (no React)
  ask.tsx     List UI, input handling, streaming state
```

Each message runs the CLI once:

```
claude -p <prompt> --output-format stream-json --include-partial-messages --verbose
       --restricted --disable-slash-commands --strict-mcp-config
       --tools WebSearch --allowedTools WebSearch [--resume <sessionId>]
```

- **Conversation:** the session ID from the first message's `system/init` event is passed
  to `--resume` on the next message. That is what makes it a conversation.
- **Streaming:** `content_block_delta` text is shown in paced steps every 30 ms
  instead of re-rendering on every token, and the rest keeps typing out after the CLI finishes.
- **Tools:** web search only. `--restricted` alone still leaves the Read, Write and Edit
  tools in, and `--strict-mcp-config` stops claude.ai connectors (MCP servers) from loading.
  Web search must be pre-approved with `--allowedTools`, because `-p` mode cannot ask for
  permission.
- **Working directory:** the CLI runs in `os.tmpdir()` so it doesn't pick up a project's
  `CLAUDE.md`.
- **Environment:** `HOME` and `USER` are passed explicitly. Without `USER` the CLI can't find
  its Keychain login and reports "not logged in" (reproduced with
  `env -i HOME="$HOME" ~/.local/bin/claude auth status`). Raycast's environment appears not to
  provide `USER`; that is inferred from the symptom, not confirmed.
- **Rate limits:** the CLI sends a `rate_limit_event` on every call. A toast appears only
  when its status is not `allowed`.
- **Stop:** sends `SIGTERM` to the CLI process. Closing the bar mid-reply does the same.

Each message starts a new CLI process.

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| "Not logged in" | Run `claude auth status` in a terminal. If it is logged in there, check that `src/claude.ts` still passes `USER` in the spawn env. |
| "Claude CLI not found" | The CLI isn't at `~/.local/bin/claude`. Install Claude Code or change `CLAUDE_BIN` in `src/claude.ts`. |
| Reopened bar still shows the old chat | Raycast Settings → Advanced → Pop to Root Search → Immediately. |
| ⌘Space does nothing | Raycast isn't running (Spotlight's ⌘Space is disabled). Run `open -a Raycast`. |

## Development

```bash
npm run dev    # build, install into Raycast, hot-reload on save
npm run lint   # ray lint: manifest, ESLint, Prettier
npm run build  # compile check
```

- `typescript` is pinned to `^5`: `@raycast/eslint-config` requires TypeScript below 6.1.
- `@types/react` is pinned to `19.0.10` to match the copy bundled with `@raycast/api`.
- `ray lint` warns that ⌘. matches Raycast's common Pin shortcut. This extension has no Pin
  action, so the two don't clash.
