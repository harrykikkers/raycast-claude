import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";

export const CLAUDE_BIN = path.join(os.homedir(), ".local", "bin", "claude");

export interface AskOptions {
  prompt: string;
  sessionId?: string;
  onSessionId: (id: string) => void;
  onDelta: (text: string) => void;
  onDone: () => void;
  onError: (msg: string) => void;
  onWarning?: (msg: string) => void;
  bin?: string;
}

// --tools WebSearch replaces the default tool set, so Read/Write/Edit (which --restricted
// alone leaves in) are gone. --allowedTools pre-approves it: -p mode can't answer a prompt.
export function buildArgs(prompt: string, sessionId?: string): string[] {
  const args = [
    "-p",
    prompt,
    "--output-format",
    "stream-json",
    "--include-partial-messages",
    "--verbose",
    "--restricted",
    "--disable-slash-commands",
    "--strict-mcp-config", // otherwise claude.ai connectors (MCP) load despite --tools
    "--tools",
    "WebSearch",
    "--allowedTools",
    "WebSearch",
  ];
  if (sessionId) args.push("--resume", sessionId);
  return args;
}

// Per-call parse state: a web search splits the reply into several text blocks, which need a
// paragraph break between them or they run together.
export interface ParseState {
  sawText: boolean;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export function handleEvent(
  event: any,
  opts: AskOptions,
  state: ParseState = { sawText: false },
): "done" | "error" | undefined {
  switch (event?.type) {
    case "system":
      if (event.subtype === "init" && typeof event.session_id === "string") opts.onSessionId(event.session_id);
      return;
    case "stream_event": {
      const e = event.event;
      if (e?.type === "content_block_start" && e.content_block?.type === "text" && state.sawText) {
        opts.onDelta("\n\n");
      }
      if (e?.type === "content_block_delta" && e.delta?.type === "text_delta" && typeof e.delta.text === "string") {
        state.sawText = true;
        opts.onDelta(e.delta.text);
      }
      return;
    }
    case "rate_limit_event": {
      // Emitted on every call; only worth surfacing when we are actually limited.
      const info = event.rate_limit_info;
      if (info && info.status !== "allowed") {
        const resets =
          typeof info.resetsAt === "number" ? ` until ${new Date(info.resetsAt * 1000).toLocaleTimeString()}` : "";
        opts.onWarning?.(`Rate limited (${info.rateLimitType ?? "unknown window"})${resets}`);
      }
      return;
    }
    case "result":
      if (event.is_error) {
        const msg =
          (typeof event.result === "string" && event.result) ||
          (Array.isArray(event.errors) && event.errors.join("; ")) ||
          `Claude returned an error (${event.subtype ?? "unknown"})`;
        opts.onError(msg);
        return "error";
      }
      opts.onDone();
      return "done";
  }
  return;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

// Splits a stream into complete lines, holding back a trailing fragment until more data arrives.
export function createLineBuffer(onLine: (line: string) => void) {
  let tail = "";
  return {
    push(chunk: string) {
      const parts = (tail + chunk).split("\n");
      tail = parts.pop() ?? "";
      for (const p of parts) if (p.trim()) onLine(p);
    },
    flush() {
      if (tail.trim()) onLine(tail);
      tail = "";
    },
  };
}

export function askClaude(opts: AskOptions): () => void {
  const bin = opts.bin ?? CLAUDE_BIN;
  if (!existsSync(bin)) {
    opts.onError(`Claude CLI not found at ${bin}. Install Claude Code or update CLAUDE_BIN in src/claude.ts.`);
    return () => {};
  }

  let settled = false;
  let aborted = false;
  let stderr = "";
  const state: ParseState = { sawText: false };
  const settle = (outcome: "done" | "error" | undefined) => {
    if (outcome) settled = true;
  };

  const child = spawn(bin, buildArgs(opts.prompt, opts.sessionId), {
    cwd: os.tmpdir(), // keep the CLI from picking up a project's CLAUDE.md
    stdio: ["ignore", "pipe", "pipe"],
    // The CLI finds its claude.ai login in the Keychain via $USER; Raycast's environment
    // doesn't provide it, so without this the CLI reports "not logged in".
    env: {
      ...process.env,
      HOME: process.env.HOME || os.homedir(),
      USER: process.env.USER || os.userInfo().username,
    },
  });

  const lines = createLineBuffer((line) => {
    if (settled || aborted) return;
    let event: unknown;
    try {
      event = JSON.parse(line);
    } catch {
      return; // non-JSON noise; ignore
    }
    settle(handleEvent(event, opts, state));
  });

  child.stdout.setEncoding("utf8");
  child.stdout.on("data", (chunk: string) => lines.push(chunk));
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk: string) => {
    stderr = (stderr + chunk).slice(-2000);
  });

  child.on("error", (err) => {
    if (settled || aborted) return;
    settled = true;
    opts.onError(`Failed to start Claude CLI: ${err.message}`);
  });

  child.on("close", (code, signal) => {
    lines.flush();
    if (settled || aborted) return;
    settled = true;
    opts.onError(
      stderr.trim() || `Claude CLI exited unexpectedly (code ${code ?? "none"}, signal ${signal ?? "none"})`,
    );
  });

  return () => {
    if (aborted || child.exitCode !== null) return;
    aborted = true;
    child.kill("SIGTERM");
  };
}
