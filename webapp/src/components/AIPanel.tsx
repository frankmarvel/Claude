import React, { useState, useRef, useEffect } from "react";
import Anthropic from "@anthropic-ai/sdk";
import type { Note, ChatMessage, AppSettings } from "../types";

interface AIPanelProps {
  activeNote: Note | null;
  settings: AppSettings;
  onClose: () => void;
}

export default function AIPanel({ activeNote, settings, onClose }: AIPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [streamingText, setStreamingText] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamingText]);

  const handleInsertNote = () => {
    if (!activeNote) return;
    const ctx = `Here is my note titled "${activeNote.title}":\n\n${activeNote.content}`;
    setInput(ctx);
    inputRef.current?.focus();
  };

  const handleClear = () => {
    setMessages([]);
    setStreamingText("");
  };

  const handleSend = async () => {
    const text = input.trim();
    if (!text || isLoading) return;

    if (!settings.apiKey) {
      alert("Please add your Anthropic API key in Settings.");
      return;
    }

    const userMsg: ChatMessage = {
      role: "user",
      content: text,
      timestamp: Date.now(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setIsLoading(true);
    setStreamingText("");

    const client = new Anthropic({
      apiKey: settings.apiKey,
      dangerouslyAllowBrowser: true,
    });

    const history = [...messages, userMsg];
    const apiMessages: Anthropic.MessageParam[] = history.map((m) => ({
      role: m.role,
      content: m.content,
    }));

    try {
      const stream = client.messages.stream({
        model: settings.model || "claude-opus-4-6",
        max_tokens: 4096,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        thinking: { type: "adaptive" } as any,
        system: settings.systemPrompt ||
          "You are a knowledgeable assistant helping with note-taking. Be concise, clear, and helpful.",
        messages: apiMessages,
      });

      let fullText = "";

      stream.on("text", (delta) => {
        fullText += delta;
        setStreamingText(fullText);
      });

      const finalMsg = await stream.finalMessage();
      const textBlock = finalMsg.content.find((b) => b.type === "text");
      const responseText = textBlock?.type === "text" ? textBlock.text : fullText;

      setStreamingText("");
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: responseText,
          timestamp: Date.now(),
        },
      ]);
    } catch (err: unknown) {
      const message = err instanceof Anthropic.APIError
        ? `API error ${err.status}: ${err.message}`
        : err instanceof Error
        ? err.message
        : String(err);

      setStreamingText("");
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: `Error: ${message}`,
          timestamp: Date.now(),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <aside className="ai-panel">
      <div className="ai-panel-header">
        <div className="ai-panel-title">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="10" />
            <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
          Claude AI
        </div>
        <div className="ai-panel-actions">
          <button className="icon-btn" onClick={handleClear} title="Clear chat">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="3 6 5 6 21 6" />
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
            </svg>
          </button>
          <button className="icon-btn" onClick={onClose} title="Close">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
      </div>

      {!settings.apiKey && (
        <div className="ai-no-key">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
          <p>No API key set. Add your Anthropic API key in Settings.</p>
        </div>
      )}

      <div className="ai-messages">
        {messages.length === 0 && !streamingText && (
          <div className="ai-empty">
            <p>Ask Claude anything about your notes, or have it help you write, summarize, and explore ideas.</p>
          </div>
        )}
        {messages.map((msg, i) => (
          <div key={i} className={`ai-message ai-message--${msg.role}`}>
            <div className="ai-message-role">{msg.role === "user" ? "You" : "Claude"}</div>
            <div className="ai-message-content">{msg.content}</div>
          </div>
        ))}
        {streamingText && (
          <div className="ai-message ai-message--assistant">
            <div className="ai-message-role">Claude</div>
            <div className="ai-message-content">
              {streamingText}
              <span className="ai-cursor" />
            </div>
          </div>
        )}
        {isLoading && !streamingText && (
          <div className="ai-thinking">
            <span />
            <span />
            <span />
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <div className="ai-input-area">
        {activeNote && (
          <button className="ai-insert-note-btn" onClick={handleInsertNote}>
            Insert current note
          </button>
        )}
        <textarea
          ref={inputRef}
          className="ai-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask Claude… (Ctrl+Enter to send)"
          rows={3}
          disabled={isLoading}
        />
        <button
          className="ai-send-btn"
          onClick={handleSend}
          disabled={isLoading || !input.trim()}
        >
          {isLoading ? "Thinking…" : "Send"}
        </button>
      </div>
    </aside>
  );
}
