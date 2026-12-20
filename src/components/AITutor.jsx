import React, { useEffect, useRef, useState } from "react";
import { ArrowUp, Bot, LoaderCircle, X } from "lucide-react";

export default function AITutor({ context, onClose }) {
  const [messages, setMessages] = useState([{
    role: "assistant",
    greeting: true,
    text: "Hi! I can explain a lesson, quiz you, or help build a study plan. What would you like to learn?",
  }]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const listRef = useRef(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, loading]);

  async function sendMessage(event) {
    event.preventDefault();
    const text = input.trim();
    if (!text || loading) return;

    const nextMessages = [...messages, { role: "user", text }];
    setMessages(nextMessages);
    setInput("");
    setError("");
    setLoading(true);
    try {
      const response = await fetch("/.netlify/functions/study-tutor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextMessages.filter((message) => !message.greeting && message.role !== "error").slice(-10),
          context,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || `The AI tutor returned HTTP ${response.status}.`);
      setMessages((current) => [...current, { role: "assistant", text: result.reply }]);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="ai-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="ai-dialog" role="dialog" aria-modal="true" aria-labelledby="ai-title">
        <header className="ai-header">
          <div className="ai-heading-icon"><Bot size={23} /></div>
          <div><h2 id="ai-title">AI Study Assistant</h2><p>{context?.courseTitle || "Ask about any subject"}</p></div>
          <button className="icon-button" onClick={onClose} aria-label="Close AI study assistant"><X size={21} /></button>
        </header>
        {context?.lessonTitle && <div className="ai-context">Studying: <strong>{context.lessonTitle}</strong></div>}
        <div className="ai-messages" ref={listRef} aria-live="polite">
          {messages.map((message, index) => (
            <div className={`ai-message ${message.role === "user" ? "from-user" : ""}`} key={`${index}-${message.role}`}>
              {message.role === "assistant" && <Bot size={17} aria-hidden="true" />}
              <p>{message.text}</p>
            </div>
          ))}
          {loading && <div className="ai-message"><LoaderCircle className="spinner" size={18} /><p>Thinking…</p></div>}
          {error && <p className="ai-error" role="alert">{error}</p>}
        </div>
        <form className="ai-form" onSubmit={sendMessage}>
          <textarea
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
            placeholder="Ask for an explanation, quiz, or study plan…"
            aria-label="Message the AI study assistant"
            rows={2}
            maxLength={2000}
          />
          <button className="primary-button" type="submit" disabled={!input.trim() || loading} aria-label="Send message"><ArrowUp size={19} /></button>
        </form>
        <p className="ai-disclaimer">AI can make mistakes. Check important details against your course material.</p>
      </section>
    </div>
  );
}
