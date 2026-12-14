import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Sparkles,
  X,
  Send,
  RotateCcw,
  MessageSquareText,
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
} from "lucide-react";

import API from "../services/api";
import { useFinance } from "../context/FinanceContext";
import { useLanguage } from "../context/LanguageContext";
import { translatePersonaName } from "../utils/localeFormat";

const STARTER_PROMPT_KEYS = [
  "coach.starters.losingMoney",
  "coach.starters.auditSubscriptions",
  "coach.starters.riskyBudgets",
  "coach.starters.reachGoalFaster",
];

function renderInlineBold(text) {
  const parts = String(text || "").split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    return <span key={idx}>{part}</span>;
  });
}

function FormattedFallbackMessage({ text }) {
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

  lines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();
    if (!trimmed) return;

    if (/^#{1,4}\s+/.test(trimmed)) {
      flushBullets(idx);
      blocks.push(
        <h4 key={idx} className="bento-chat-heading">
          {renderInlineBold(trimmed.replace(/^#{1,4}\s+/, ""))}
        </h4>
      );
      return;
    }

    if (/^([-*•]|\d+\.)\s+/.test(trimmed)) {
      bulletBuffer.push(
        <li key={idx} className="bento-chat-bullet">
          {renderInlineBold(trimmed.replace(/^([-*•]|\d+\.)\s+/, ""))}
        </li>
      );
      return;
    }

    flushBullets(idx);
    blocks.push(
      <p key={idx} className="bento-chat-para">
        {renderInlineBold(trimmed)}
      </p>
    );
  });
  flushBullets("end");

  return <div className="bento-chat-formatted">{blocks}</div>;
}

function StructuredCoachMessage({
  structured,
  onNavigateLink,
  onFollowUpClick,
  isLatest,
  disabled,
  recommendedStepsLabel,
}) {
  return (
    <div className="bento-chat-structured">
      {structured.summary && (
        <p className="bento-chat-summary">{renderInlineBold(structured.summary)}</p>
      )}

      {structured.findings?.length > 0 && (
        <div className="bento-chat-findings">
          {structured.findings.map((item, idx) => (
            <div
              key={`${item.title}-${idx}`}
              className={`bento-chat-finding-card ${item.severity || "good"}`}
            >
              <div className="bento-chat-finding-top">
                <span className="bento-chat-finding-title">
                  <i className={`bento-chat-dot ${item.severity || "good"}`} />
                  <strong>{item.title}</strong>
                </span>
                <span className={`bento-chat-metric-pill ll-tabular ${item.severity || "good"}`}>
                  {item.metric}
                </span>
              </div>
              <p>{item.detail}</p>
            </div>
          ))}
        </div>
      )}

      {structured.actionSteps?.length > 0 && (
        <div className="bento-chat-actions-box">
          <span className="bento-chat-actions-label">{recommendedStepsLabel}</span>
          <ul>
            {structured.actionSteps.map((step, idx) => (
              <li key={idx}>
                <CheckCircle2 size={13} />
                <span>{renderInlineBold(step)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {structured.quickLink && (
        <button
          type="button"
          className="bento-chat-quicklink-btn"
          onClick={() => onNavigateLink(structured.quickLink.route)}
        >
          <span>{structured.quickLink.label}</span>
          <ArrowUpRight size={14} />
        </button>
      )}

      {isLatest && !disabled && structured.followUps?.length > 0 && (
        <div className="bento-chat-followups">
          {structured.followUps.map((q) => (
            <button
              key={q}
              type="button"
              className="bento-chat-starter-chip"
              onClick={() => onFollowUpClick(q)}
            >
              {q}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function FinanceCoachDrawer() {
  const location = useLocation();
  const navigate = useNavigate();
  const { curatedProfile } = useFinance();
  const { t, language } = useLanguage();

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [messages, setMessages] = useState(() => [
    {
      id: "welcome",
      role: "model",
      systemKey: "coach.welcomeMessage",
      text: "",
      structured: null,
    },
  ]);

  const scrollRef = useRef(null);
  const msgCounterRef = useRef(1);

  useEffect(() => {
    if (open && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, open, sending]);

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
      structured: null,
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

      const res = await API.post("/coach/chat", {
        message: clean,
        history: historyPayload,
        language,
      });

      if (res.data?.success && (res.data.structured || res.data.reply)) {
        msgCounterRef.current += 1;
        setMessages((prev) => [
          ...prev,
          {
            id: `m-${msgCounterRef.current}`,
            role: "model",
            text: res.data.reply || res.data.structured?.summary || "",
            structured: res.data.structured || null,
          },
        ]);
      } else {
        setError(res.data?.message || t("coach.errorResponse"));
      }
    } catch (err) {
      setError(err.response?.data?.message || t("coach.errorUnavailable"));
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
        systemKey: "coach.clearedMessage",
        text: "",
        structured: null,
      },
    ]);
  };

  const handleNavigateLink = (route) => {
    setOpen(false);
    navigate(route);
  };

  const showInitialStarters = messages.length === 1 && !sending;
  const localizedArchetype = curatedProfile?.archetypeName
    ? translatePersonaName(
        curatedProfile.archetypeId || curatedProfile.archetypeName,
        t,
        curatedProfile.archetypeName
      )
    : "";

  return (
    <div className="bento-chatbot-root">
      {open && (
        <aside
          className="bento-chat-drawer"
          aria-label={t("a11y.coachDrawerLabel")}
        >
          <div className="bento-chat-header">
            <div className="bento-chat-header-title">
              <span className="bento-chat-avatar">
                <Sparkles size={16} />
              </span>
              <div>
                <strong>{t("coach.shortTitle")}</strong>
                <span>
                  {localizedArchetype
                    ? t("coach.archetypeDiagnostics", {
                        archetype: localizedArchetype,
                      })
                    : t("coach.liveDiagnostics")}
                </span>
              </div>
            </div>

            <div className="bento-chat-header-actions">
              <button
                type="button"
                className="bento-chat-icon-btn"
                onClick={handleReset}
                title={t("a11y.resetChatTooltip")}
                aria-label={t("a11y.resetChat")}
              >
                <RotateCcw size={15} />
              </button>
              <button
                type="button"
                className="bento-chat-icon-btn"
                onClick={() => setOpen(false)}
                title={t("a11y.closeCoach")}
                aria-label={t("a11y.closeCoach")}
              >
                <X size={16} />
              </button>
            </div>
          </div>

          <div className="bento-chat-messages" ref={scrollRef}>
            {messages.map((msg, idx) => {
              const isLatest = idx === messages.length - 1;
              const resolvedText = msg.systemKey ? t(msg.systemKey) : msg.text;
              return (
                <div
                  key={msg.id}
                  className={`bento-chat-bubble ${msg.role === "user" ? "user" : "model"} ${
                    msg.structured ? "rich" : ""
                  }`}
                >
                  {msg.role === "model" ? (
                    msg.structured ? (
                      <StructuredCoachMessage
                        structured={msg.structured}
                        onNavigateLink={handleNavigateLink}
                        onFollowUpClick={sendMessage}
                        isLatest={isLatest}
                        disabled={sending}
                        recommendedStepsLabel={t("coach.recommendedNextSteps")}
                      />
                    ) : (
                      <FormattedFallbackMessage text={resolvedText} />
                    )
                  ) : (
                    <p>{resolvedText}</p>
                  )}
                </div>
              );
            })}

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

          {showInitialStarters && (
            <div className="bento-chat-starters">
              {STARTER_PROMPT_KEYS.map((promptKey) => {
                const promptText = t(promptKey);
                return (
                  <button
                    key={promptKey}
                    type="button"
                    className="bento-chat-starter-chip"
                    onClick={() => sendMessage(promptText)}
                  >
                    {promptText}
                  </button>
                );
              })}
            </div>
          )}

          <form className="bento-chat-input-bar" onSubmit={handleSubmit}>
            <input
              type="text"
              placeholder={t("coach.placeholder")}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={sending}
              maxLength={1500}
            />
            <button
              type="submit"
              className="bento-chat-send-btn"
              disabled={sending || !input.trim()}
              aria-label={t("a11y.sendMessage")}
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
        aria-label={open ? t("a11y.closeCoach") : t("a11y.openCoach")}
      >
        {open ? (
          <X size={20} />
        ) : (
          <>
            <MessageSquareText size={18} />
            <span>{t("coach.fabLabel")}</span>
          </>
        )}
      </button>
    </div>
  );
}

export default FinanceCoachDrawer;
