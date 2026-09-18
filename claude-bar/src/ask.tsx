import { Action, ActionPanel, Icon, Keyboard, List, Toast, showToast } from "@raycast/api";
import { useCallback, useEffect, useRef, useState } from "react";
import { askClaude } from "./claude";

type Status = "streaming" | "done" | "stopped" | "error";

interface Message {
  id: string;
  prompt: string;
  reply: string;
  status: Status;
  error?: string;
}

// The CLI delivers text in uneven bursts ("1", then "2\n3\n4\n5", ...). Rather than showing each
// burst at once, reveal the backlog a few characters per tick so it reads like typing. The step
// scales with the backlog, so a long burst plays out over ~DRAIN_TICKS ticks instead of lagging.
const TICK_MS = 30;
const DRAIN_TICKS = 8;

// How many characters to reveal from `pending` this tick, never splitting a surrogate pair.
function stepSize(pending: string): number {
  let n = Math.min(pending.length, Math.max(1, Math.ceil(pending.length / DRAIN_TICKS)));
  const code = pending.charCodeAt(n - 1);
  if (code >= 0xd800 && code <= 0xdbff && n < pending.length) n++;
  return n;
}

const TITLE_MAX = 40;

// List rows show a short preview of the prompt; the full prompt is in the detail pane.
function shortTitle(prompt: string): string {
  const chars = Array.from(prompt.replace(/\s+/g, " "));
  if (chars.length <= TITLE_MAX) return chars.join("");
  const head = chars.slice(0, TITLE_MAX - 1).join("");
  return `${head.trimEnd()}…`;
}

function toMarkdown(m: Message): string {
  let md = `**You:** ${m.prompt}\n\n---\n\n${m.reply || (m.status === "streaming" ? "_Thinking…_" : "")}`;
  if (m.status === "stopped") md += "\n\n_Stopped._";
  if (m.status === "error") md += `\n\n> **Error:** ${m.error ?? "unknown"}`;
  return md;
}

export default function Command() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [searchText, setSearchText] = useState("");
  const [selectedId, setSelectedId] = useState<string | undefined>();

  const sessionIdRef = useRef<string | undefined>(undefined);
  const abortRef = useRef<(() => void) | null>(null);
  const bufferRef = useRef("");
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const activeIdRef = useRef<string | null>(null);
  // Set when the CLI reports done; the status is applied once the backlog has been typed out.
  const doneRef = useRef(false);

  const streaming = messages.some((m) => m.status === "streaming");

  const update = useCallback((id: string, patch: (m: Message) => Partial<Message>) => {
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch(m) } : m)));
  }, []);

  // Move all buffered text into state at once; used when stopping or on error.
  const flush = useCallback(() => {
    const id = activeIdRef.current;
    const chunk = bufferRef.current;
    if (!id || !chunk) return;
    bufferRef.current = "";
    update(id, (m) => ({ reply: m.reply + chunk }));
  }, [update]);

  const finish = useCallback(
    (status: Status, error?: string) => {
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = null;
      flush();
      const id = activeIdRef.current;
      if (id) update(id, () => ({ status, error }));
      activeIdRef.current = null;
      abortRef.current = null;
      doneRef.current = false;
    },
    [flush, update],
  );

  // Reveal the next few buffered characters; once the CLI is done and the buffer is empty, finish.
  const tick = useCallback(() => {
    const id = activeIdRef.current;
    const pending = bufferRef.current;
    if (!id) return;
    if (!pending) {
      if (doneRef.current) finish("done");
      return;
    }
    const n = stepSize(pending);
    bufferRef.current = pending.slice(n);
    update(id, (m) => ({ reply: m.reply + pending.slice(0, n) }));
  }, [finish, update]);

  // Kill any running process when the command unmounts, so dismissing Raycast leaves nothing behind.
  useEffect(
    () => () => {
      abortRef.current?.();
      if (timerRef.current) clearInterval(timerRef.current);
    },
    [],
  );

  const send = useCallback(() => {
    const prompt = searchText.trim();
    if (!prompt) return;
    if (activeIdRef.current) {
      showToast({ style: Toast.Style.Failure, title: "Still replying", message: "Wait, or press ⌘. to stop" });
      return;
    }

    const id = `${Date.now()}`;
    activeIdRef.current = id;
    bufferRef.current = "";
    doneRef.current = false;
    setMessages((prev) => [{ id, prompt, reply: "", status: "streaming" }, ...prev]);
    setSelectedId(id);
    setSearchText("");

    timerRef.current = setInterval(tick, TICK_MS);
    const abort = askClaude({
      prompt,
      sessionId: sessionIdRef.current,
      onSessionId: (sid) => {
        sessionIdRef.current = sid;
      },
      onDelta: (text) => {
        bufferRef.current += text;
      },
      onDone: () => {
        doneRef.current = true; // tick() finishes once the backlog is typed out
      },
      onError: (msg) => {
        finish("error", msg);
        showToast({ style: Toast.Style.Failure, title: "Claude error", message: msg });
      },
      onWarning: (msg) => {
        showToast({ style: Toast.Style.Failure, title: "Claude rate limit", message: msg });
      },
    });
    // askClaude can fail synchronously (missing binary), in which case finish() already ran.
    if (activeIdRef.current === id) abortRef.current = abort;
  }, [searchText, tick, finish]);

  const stop = useCallback(() => {
    if (!abortRef.current) return;
    abortRef.current();
    // If the reply had already arrived and was only still typing out, it's complete, not stopped.
    finish(doneRef.current ? "done" : "stopped");
  }, [finish]);

  const newChat = useCallback(() => {
    abortRef.current?.();
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    abortRef.current = null;
    activeIdRef.current = null;
    bufferRef.current = "";
    doneRef.current = false;
    sessionIdRef.current = undefined;
    setMessages([]);
    setSelectedId(undefined);
    setSearchText("");
  }, []);

  const sendAction = <Action title="Send" icon={Icon.Message} onAction={send} />;
  const stopAction = streaming ? (
    <Action title="Stop Streaming" icon={Icon.Stop} shortcut={{ modifiers: ["cmd"], key: "." }} onAction={stop} />
  ) : null;
  const newChatAction = (
    <Action title="New Chat" icon={Icon.Plus} shortcut={Keyboard.Shortcut.Common.New} onAction={newChat} />
  );

  return (
    <List
      filtering={false}
      isShowingDetail={messages.length > 0}
      isLoading={streaming}
      searchText={searchText}
      onSearchTextChange={setSearchText}
      searchBarPlaceholder={messages.length ? "Reply…" : "Ask Claude…"}
      selectedItemId={selectedId}
      onSelectionChange={(id) => setSelectedId(id ?? undefined)}
      actions={
        <ActionPanel>
          {sendAction}
          {newChatAction}
        </ActionPanel>
      }
    >
      {messages.length === 0 ? (
        <List.EmptyView
          icon={Icon.SpeechBubble}
          title="Ask Claude anything"
          description="Type, then press Enter"
          actions={
            <ActionPanel>
              {sendAction}
              {newChatAction}
            </ActionPanel>
          }
        />
      ) : (
        messages.map((m) => (
          <List.Item
            key={m.id}
            id={m.id}
            title={shortTitle(m.prompt)}
            icon={
              m.status === "streaming"
                ? Icon.CircleProgress
                : m.status === "error"
                  ? Icon.ExclamationMark
                  : m.status === "stopped"
                    ? Icon.Stop
                    : Icon.SpeechBubble
            }
            detail={<List.Item.Detail markdown={toMarkdown(m)} />}
            actions={
              <ActionPanel>
                {sendAction}
                {stopAction}
                <Action.CopyToClipboard title="Copy Reply" content={m.reply} shortcut={Keyboard.Shortcut.Common.Copy} />
                {newChatAction}
              </ActionPanel>
            }
          />
        ))
      )}
    </List>
  );
}
