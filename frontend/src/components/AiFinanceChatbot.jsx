import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import {
  Sparkles,
  X,
  Send,
  RotateCcw,
  MessageSquareText,
  AlertCircle,
} from "lucide-react";

import API from "../services/api";
import { useFinance } from "../context/FinanceContext";

const STARTER_PROMPTS = [
  "Where am I losing money right now?",
  "Audit my recurring subscriptions",
  "Which budgets are at risk this month?",
  "How can I reach my top goal faster?",
];

function renderFormattedLine(text, lineIdx) {
  const trimmed = text.trim();
  if (!trimmed) return null;

  const isBullet = /^[-*•]\s+/.test(trimmed);
  const content = isBullet ? trimmed.replace(/^[-*•]\s+/, "") : trimmed;

  // Render **bold** spans safely without raw HTML injection
  const parts = content.split(/(\*\*[^*]+\*\*)/g);
  const rendered = parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    return <span key={idx}>{part}</span>;
  });

  if (isBullet) {
    return (
      <li key={lineIdx} className="bento-chat-bullet">
        {rendered}
      </li>
    );
  }
  return (
    <p key={lineIdx} className="bento-chat-para">
      {rendered}
    </p>
  );
}

function FormattedMessage({ text }) {
  const lines = String(text || "").split("\n");
  const blocks = [];
  let bulletBuffer = [];

  const flushBullets = (key) => {
    if (bulletBuffer.length > 0) {
      blocks.push(
        <ul key={`ul-${key}`} className="bento-chat-list">
          {bulletBuffer}
        </ul>
      );
      bulletBuffer = [];
    }
  };

  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (/^[-*•]\s+/.test(trimmed)) {
      bulletBuffer.push(renderFormattedLine(line, idx));
    } else {
      flushBullets(idx);
      const node = renderFormattedLine(line, idx);
      if (node) blocks.push(node);
    }
  });
  flushBullets("end");

  return <div className="bento-chat-formatted">{blocks}</div>;
}

function AiFinanceChatbot() {
  const location = useLocation();
  const { curatedProfile } = useFinance();

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [messages, setMessages] = useState(() => [
    {
      id: "welcome",
      role: "model",
      text: "Hi! I'm your **LifeLedger AI Coach**. Ask me where your money is leaking, which budgets are tight, or how to optimize your recurring bills.",
    },
  ]);

  const scrollRef = useRef(null);
  const msgCounterRef = useRef(1);

  useEffect(() => {
    if (open && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, open, sending]);

  // Hide floating chat on the fullscreen onboarding quiz
  if (location.pathname === "/onboarding") {
    return null;
  }

  const sendMessage = async (promptText) => {
    const clean = String(promptText ?? input).trim();
    if (!clean || sending) return;

    setError("");
    msgCounterRef.current += 1;
    const userMsg = {
      id: `u-${msgCounterRef.current}`,
      role: "user",
      text: clean,
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput("");
    setSending(true);

    try {
      const historyPayload = nextMessages
        .filter((m) => m.id !== "welcome")
        .slice(0, -1)
        .map((m) => ({ role: m.role, text: m.text }));

      const res = await API.post("/ai/chat", {
        message: clean,
        history: historyPayload,
      });

      if (res.data?.success && res.data.reply) {
        msgCounterRef.current += 1;
        setMessages((prev) => [
          ...prev,
          {
            id: `m-${msgCounterRef.current}`,
            role: "model",
            text: res.data.reply,
          },
        ]);
      } else {
        setError(res.data?.message || "Could not get a response from AI Coach.");
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to reach AI Coach right now. Please try again."
      );
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendMessage();
  };

  const handleReset = () => {
    setError("");
    setMessages([
      {
        id: "welcome",
        role: "model",
        text: "Chat cleared. Ask me anything about your spending leaks, budgets, subscriptions, or savings pace!",
      },
    ]);
  };

  return (
    <div className="bento-chatbot-root">
      {open && (
        <aside
          className="bento-chat-drawer"
          aria-label="LifeLedger AI Financial Coach"
        >
          <div className="bento-chat-header">
            <div className="bento-chat-header-title">
              <span className="bento-chat-avatar">
                <Sparkles size={16} />
              </span>
              <div>
                <strong>AI Financial Coach</strong>
                <span>
                  {curatedProfile?.archetypeName
                    ? `${curatedProfile.archetypeName} diagnostics`
                    : "Live ledger diagnostics"}
                </span>
              </div>
            </div>

            <div className="bento-chat-header-actions">
              <button
                type="button"
                className="bento-chat-icon-btn"
                onClick={handleReset}
                title="Start fresh conversation"
                aria-label="Reset chat"
              >
                <RotateCcw size={15} />
              </button>
              <button
                type="button"
                className="bento-chat-icon-btn"
                onClick={() => setOpen(false)}
                title="Close AI Coach"
                aria-label="Close chat"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          <div className="bento-chat-messages" ref={scrollRef}>
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`bento-chat-bubble ${msg.role === "user" ? "user" : "model"}`}
              >
                {msg.role === "model" ? (
                  <FormattedMessage text={msg.text} />
                ) : (
                  <p>{msg.text}</p>
                )}
              </div>
            ))}

            {sending && (
              <div className="bento-chat-bubble model typing">
                <span />
                <span />
                <span />
              </div>
            )}

            {error && (
              <div className="bento-chat-error">
                <AlertCircle size={15} />
                <span>{error}</span>
              </div>
            )}
          </div>

          {messages.length <= 2 && !sending && (
            <div className="bento-chat-starters">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  className="bento-chat-starter-chip"
                  onClick={() => sendMessage(prompt)}
                >
                  {prompt}
                </button>
              ))}
            </div>
          )}

          <form className="bento-chat-input-bar" onSubmit={handleSubmit}>
            <input
              type="text"
              placeholder="Ask where your money is going..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={sending}
              maxLength={1500}
            />
            <button
              type="submit"
              className="bento-chat-send-btn"
              disabled={sending || !input.trim()}
              aria-label="Send message"
            >
              <Send size={15} />
            </button>
          </form>
        </aside>
      )}

      <button
        type="button"
        className={`bento-chat-fab ${open ? "is-open" : ""}`}
        onClick={() => setOpen((prev) => !prev)}
        aria-label={open ? "Close AI Financial Coach" : "Open AI Financial Coach"}
      >
        {open ? (
          <X size={20} />
        ) : (
          <>
            <MessageSquareText size={18} />
            <span>AI Coach</span>
          </>
        )}
      </button>
    </div>
  );
}

export default AiFinanceChatbot;
