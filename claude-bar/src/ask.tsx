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

const FLUSH_MS = 50;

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

  const streaming = messages.some((m) => m.status === "streaming");

  const update = useCallback((id: string, patch: (m: Message) => Partial<Message>) => {
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch(m) } : m)));
  }, []);

  // Move buffered deltas into state; called on the interval and once more when the turn ends.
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
    },
    [flush, update],
  );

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
    setMessages((prev) => [{ id, prompt, reply: "", status: "streaming" }, ...prev]);
    setSelectedId(id);
    setSearchText("");

    timerRef.current = setInterval(flush, FLUSH_MS);
    const abort = askClaude({
      prompt,
      sessionId: sessionIdRef.current,
      onSessionId: (sid) => {
        sessionIdRef.current = sid;
      },
      onDelta: (text) => {
        bufferRef.current += text;
      },
      onDone: () => finish("done"),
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
  }, [searchText, flush, finish]);

  const stop = useCallback(() => {
    if (!abortRef.current) return;
    abortRef.current();
    finish("stopped");
  }, [finish]);

  const newChat = useCallback(() => {
    abortRef.current?.();
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    abortRef.current = null;
    activeIdRef.current = null;
    bufferRef.current = "";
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
            title={m.prompt}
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
