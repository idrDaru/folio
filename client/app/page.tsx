"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icon";
import { useWorkspace } from "@/components/workspace";

type Message = { role: "user" | "assistant"; content: string };
const starters = [
  {
    icon: "file" as const,
    title: "Find the big picture",
    description: "Turn a long document into a short summary.",
    prompt: "Summarize the key points from my documents.",
  },
  {
    icon: "search" as const,
    title: "Go straight to the answer",
    description: "Find that one detail in your documents.",
    prompt: "Help me find a specific detail in my documents: ",
  },
  {
    icon: "layers" as const,
    title: "Connect the dots",
    description: "Explore ideas across your knowledge base.",
    prompt: "What common themes appear across my documents?",
  },
];

export default function ChatPage() {
  const { datasetTotal, loading, listError } = useWorkspace();
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState<number | null>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, sending]);
  useEffect(() => () => controller.current?.abort(), []);

  function reset() {
    controller.current?.abort();
    controller.current = null;
    setMessages([]);
    setDraft("");
    setError("");
    setSending(false);
    textarea.current?.focus();
  }

  async function send() {
    const content = draft.trim();
    if (!content || sending) return;
    const next: Message[] = [...messages, { role: "user", content }];
    setMessages(next);
    setDraft("");
    setSending(true);
    setError("");
    const request = new AbortController();
    controller.current = request;
    try {
      const response = await fetch("/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next }),
        signal: request.signal,
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(
          result.error || "We couldn’t send your message. Please try again.",
        );
      setMessages([...next, { role: "assistant", content: result.message }]);
    } catch (cause) {
      if (!request.signal.aborted) {
        setError(
          cause instanceof Error
            ? cause.message
            : "Something went wrong. Please try again.",
        );
        setDraft(content);
        setMessages(messages);
      }
    } finally {
      if (controller.current === request) {
        setSending(false);
        controller.current = null;
      }
    }
  }

  return (
    <div className="chat-page">
      <div className="page-heading chat-heading">
        <div>
          <h1>
            Chatbot <span className="label">YOUR KNOWLEDGE, CONNECTED</span>
          </h1>
          <p>A little curiosity. A lot of clarity.</p>
        </div>
        <button className="button secondary" onClick={reset}>
          <Icon name="plus" />
          New conversation
        </button>
      </div>
      <div className={`chat-body ${messages.length ? "has-messages" : ""}`}>
        {messages.length === 0 ? (
          <div className="chat-welcome">
            <div className="welcome-symbol">
              <Icon name="sparkles" size={31} />
              <span className="symbol-dot" />
            </div>
            <div className="eyebrow">LESS SEARCHING. MORE UNDERSTANDING.</div>
            <h2>
              Your documents.
              <br />
              <span>A world of answers.</span>
            </h2>
            <p className="welcome-description">
              Ask a question, explore an idea, or uncover something new.
              <br className="desktop-break" /> Make your knowledge work for you.
            </p>
            <div className="starter-grid">
              {starters.map((starter) => (
                <button
                  className="starter-card"
                  key={starter.title}
                  onClick={() => {
                    setDraft(starter.prompt);
                    textarea.current?.focus();
                  }}
                >
                  <Icon name={starter.icon} size={20} />
                  <Icon
                    name="arrow-up-right"
                    size={15}
                    className="starter-arrow"
                  />
                  <strong>{starter.title}</strong>
                  <span>{starter.description}</span>
                </button>
              ))}
            </div>
            <div className="welcome-tip">
              <Icon name="bulb" size={15} />
              <span>
                Good answers start with good sources.{" "}
                <Link href="/datasets">
                  Add your documents <span aria-hidden="true">↗</span>
                </Link>
              </span>
            </div>
          </div>
        ) : (
          <div
            className="messages"
            role="log"
            aria-label="Conversation"
            aria-live="polite"
          >
            {messages.map((message, index) => (
              <div className={`message ${message.role}`} key={index}>
                <div
                  className={`message-avatar ${message.role === "assistant" ? "assistant-avatar" : ""}`}
                >
                  {message.role === "assistant" ? (
                    <Icon name="sparkles" size={18} />
                  ) : (
                    "Y"
                  )}
                </div>
                <div className="message-content">
                  <strong>{message.role === "user" ? "You" : "Folio"}</strong>
                  <p>{message.content}</p>
                  {message.role === "assistant" && (
                    <button
                      className="text-button copy-button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(message.content);
                          setCopied(index);
                        } catch {
                          setError(
                            "Couldn’t copy the answer. Select the text to copy it manually.",
                          );
                        }
                      }}
                    >
                      <Icon
                        name={copied === index ? "check" : "copy"}
                        size={13}
                      />
                      {copied === index ? "Copied" : "Copy answer"}
                    </button>
                  )}
                </div>
              </div>
            ))}
            {sending && (
              <div className="message">
                <div className="message-avatar assistant-avatar">
                  <Icon name="sparkles" size={18} />
                </div>
                <div className="thinking">
                  <span />
                  <span />
                  <span />
                  <span className="sr-only">Thinking…</span>
                </div>
              </div>
            )}
            <div ref={bottom} />
          </div>
        )}
      </div>
      <div className="composer-area">
        {error && (
          <div className="notice error" role="alert">
            <Icon name="info" size={17} />
            <span>{error}</span>
            <button
              className="icon-button"
              aria-label="Dismiss error"
              onClick={() => setError("")}
            >
              <Icon name="close" size={15} />
            </button>
          </div>
        )}
        <form
          className="composer"
          onSubmit={(event) => {
            event.preventDefault();
            void send();
          }}
        >
          <label className="sr-only" htmlFor="message">
            Your message
          </label>
          <textarea
            ref={textarea}
            id="message"
            placeholder="What would you like to know?"
            value={draft}
            maxLength={12000}
            rows={2}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (
                event.key === "Enter" &&
                !event.shiftKey &&
                !event.nativeEvent.isComposing
              ) {
                event.preventDefault();
                void send();
              }
            }}
          />
          <div className="composer-toolbar">
            <Link className="source-link" href="/datasets">
              <Icon name="database" size={15} />
              <span>
                {loading
                  ? "Loading sources…"
                  : listError
                    ? "Library unavailable"
                    : `${datasetTotal} file${datasetTotal === 1 ? "" : "s"} in your library`}
              </span>
              <Icon name="chevron-down" size={12} />
            </Link>
            <div className="send-tools">
              <span className="keyboard-hint">↵ to send</span>
              <button
                type="submit"
                className="send-button"
                disabled={!draft.trim() || sending}
                aria-label="Send message"
              >
                <Icon name="arrow-up" size={19} />
              </button>
            </div>
          </div>
        </form>
        <p className="composer-disclaimer">
          <Icon name="shield" size={12} />A little verification goes a long way.
          Always check important information.
        </p>
      </div>
    </div>
  );
}
