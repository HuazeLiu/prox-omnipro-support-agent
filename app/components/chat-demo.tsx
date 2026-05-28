"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import type { AgentAnswer, Citation, ManualImage, VisualHelper } from "@/lib/types";

type ChatMessage =
  | { role: "user"; content: string }
  | { role: "assistant"; content: AgentAnswer }
  | { role: "error"; content: string };

const EXAMPLES = [
  "For TIG welding, where should I connect the torch and ground clamp?",
  "What polarity should I use for flux-cored welding?",
  "What settings should I start with for MIG welding 1/8 inch steel?",
  "Why am I getting porosity in my weld?",
  "My wire is feeding but I am not getting an arc. What should I check?"
];

export function ChatDemo() {
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState(0);

  useEffect(() => {
    if (!loading) return;
    const timer = window.setInterval(() => setLoadingStep((step) => (step + 1) % LOADING_STEPS.length), 1100);
    return () => window.clearInterval(timer);
  }, [loading]);

  async function ask(nextQuestion: string) {
    const trimmed = nextQuestion.trim();
    if (!trimmed || loading) return;
    setMessages((current) => [...current, { role: "user", content: trimmed }]);
    setQuestion("");
    setLoadingStep(0);
    setLoading(true);
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: trimmed })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Request failed");
      setMessages((current) => [...current, { role: "assistant", content: data as AgentAnswer }]);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      setMessages((current) => [...current, { role: "error", content: message }]);
    } finally {
      setLoading(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void ask(question);
  }

  return (
    <main className="shell">
      <section className="hero">
        <div>
          <p className="eyebrow">Local manual-grounded AI support</p>
          <h1>ProxWeld for Vulcan OmniPro 220</h1>
          <p className="lede">
            Ask setup, polarity, duty cycle, controls, or troubleshooting questions. Answers are grounded in the bundled
            manuals and include page citations plus relevant manual visuals.
          </p>
          <div className="hero-actions">
            <a href="/extracted/owner-manual-p08.png" target="_blank">
              Inspect front panel page
            </a>
            <a href="/extracted/selection-chart-p01.png" target="_blank">
              Open selection chart
            </a>
          </div>
        </div>
        <div className="product-card">
          <img src="/product.webp" alt="Vulcan OmniPro 220 welder" />
          <img src="/product-inside.webp" alt="Vulcan OmniPro 220 inside panel" />
        </div>
      </section>

      <section className="examples">
        {EXAMPLES.map((example) => (
          <button key={example} onClick={() => void ask(example)} type="button">
            {example}
          </button>
        ))}
      </section>

      <section className="chat-panel">
        <div className="messages" aria-live="polite">
          {messages.length === 0 ? (
            <div className="empty-state">
              <h2>Try a real support question</h2>
              <p>
                The agent retrieves page-level evidence first, then Claude writes a cited answer and the UI renders any
                useful diagrams or troubleshooting helpers.
              </p>
            </div>
          ) : (
            messages.map((message, index) => <MessageView key={index} message={message} />)
          )}
          {loading ? <div className="assistant-card loading">{LOADING_STEPS[loadingStep]}</div> : null}
        </div>

        <form className="composer" onSubmit={submit}>
          <textarea
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            placeholder="Ask about TIG torch polarity, flux-cored setup, duty cycle, porosity, front panel controls..."
            rows={3}
          />
          <button type="submit" disabled={loading || question.trim().length < 2}>
            Ask
          </button>
        </form>
      </section>
    </main>
  );
}

const LOADING_STEPS = ["Searching manual evidence...", "Reading cited pages...", "Generating grounded answer..."];

function MessageView({ message }: { message: ChatMessage }) {
  if (message.role === "user") {
    return <div className="user-card">{message.content}</div>;
  }
  if (message.role === "error") {
    return <div className="error-card">{message.content}</div>;
  }
  return <AssistantAnswer answer={message.content} />;
}

function AssistantAnswer({ answer }: { answer: AgentAnswer }) {
  const [selectedImage, setSelectedImage] = useState<ManualImage | null>(null);
  const [highlightedCitation, setHighlightedCitation] = useState<string | null>(null);

  function openCitation(citation: Citation) {
    const key = citationKey(citation);
    setHighlightedCitation(key);
    const image = answer.images.find((candidate) => candidate.source === citation.source && candidate.page === citation.page);
    if (image) {
      setSelectedImage(image);
      return;
    }
    const card = document.getElementById(`manual-page-${key}`);
    card?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  return (
    <article className="assistant-card">
      <div className="answer-header">
        <span>Manual-grounded answer</span>
      </div>
      <p>{answer.answer}</p>
      {answer.safetyWarning ? <div className="safety">Safety: {answer.safetyWarning}</div> : null}
      {answer.steps.length ? (
        <ol>
          {answer.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      ) : null}
      {answer.visualHelpers.length ? (
        <div className="visual-grid">
          {answer.visualHelpers.map((helper, index) => (
            <VisualHelperCard key={`${helper.type}-${index}`} helper={helper} />
          ))}
        </div>
      ) : null}
      {answer.images.length ? (
        <div className="image-strip">
          {answer.images.map((image) => (
            <button
              className={`manual-image ${highlightedCitation === imageKey(image) ? "highlighted" : ""}`}
              id={`manual-page-${imageKey(image)}`}
              key={image.id}
              onClick={() => setSelectedImage(image)}
              type="button"
            >
              <img src={image.url} alt={image.caption} />
              <span>{image.caption}</span>
              <small>{image.reason ?? "Manual page evidence"}</small>
              <strong>View full manual page</strong>
            </button>
          ))}
        </div>
      ) : null}
      <div className="citations">
        {answer.citations.map((citation) => (
          <button key={`${citation.source}-${citation.page}`} onClick={() => openCitation(citation)} type="button">
            {citation.source} p.{citation.page} · {citation.section}
          </button>
        ))}
      </div>
      {answer.evidence?.length ? (
        <details className="evidence">
          <summary>Evidence snippets</summary>
          {answer.evidence.map((item) => (
            <div className="evidence-item" key={`${item.source}-${item.page}`}>
              <strong>
                {item.source} p.{item.page} · {item.section}
              </strong>
              {item.snippets.map((snippet) => (
                <blockquote key={snippet}>{snippet}</blockquote>
              ))}
            </div>
          ))}
        </details>
      ) : null}
      {selectedImage ? <ImageModal image={selectedImage} onClose={() => setSelectedImage(null)} /> : null}
    </article>
  );
}

function VisualHelperCard({ helper }: { helper: VisualHelper }) {
  if (helper.type === "wiring") return <WiringCard helper={helper} />;
  if (helper.type === "duty-cycle") return <DutyCycleCard helper={helper} />;
  if (helper.type === "selection-chart") return <SelectionChartCard helper={helper} />;
  return <FlowCard helper={helper} />;
}

function WiringCard({ helper }: { helper: Extract<VisualHelper, { type: "wiring" }> }) {
  return (
    <div className="visual-card">
      <h3>{helper.title}</h3>
      <div className="socket-diagram" aria-label={`${helper.process} wiring diagram`}>
        <div className="socket positive">+<span>{helper.positive}</span></div>
        <div className="socket negative">-<span>{helper.negative}</span></div>
      </div>
      <ul className="compact-list">
        {helper.notes.map((note) => (
          <li key={note}>{note}</li>
        ))}
      </ul>
    </div>
  );
}

function DutyCycleCard({ helper }: { helper: Extract<VisualHelper, { type: "duty-cycle" }> }) {
  const style = useMemo(
    () => ({ "--duty": `${helper.dutyCyclePercent}%` }) as CSSProperties,
    [helper.dutyCyclePercent]
  );
  return (
    <div className="visual-card">
      <h3>{helper.title}</h3>
      <div className="duty-meter" style={style}>
        <span>{helper.dutyCyclePercent}%</span>
      </div>
      <p>
        In a 10 minute window: weld about <strong>{helper.weldMinutes}</strong> minutes, then rest{" "}
        <strong>{helper.restMinutes}</strong> minutes.
      </p>
      <small>
        Source: {helper.citation.source} p.{helper.citation.page}
      </small>
    </div>
  );
}

function FlowCard({ helper }: { helper: Extract<VisualHelper, { type: "flowchart" }> }) {
  return (
    <div className="visual-card">
      <h3>{helper.title}</h3>
      <div className="flow">
        {helper.steps.map((step, index) => (
          <div className="flow-step" key={step}>
            <span>{index + 1}</span>
            {step}
          </div>
        ))}
      </div>
      {helper.citation ? (
        <small>
          Source: {helper.citation.source} p.{helper.citation.page}
        </small>
      ) : null}
    </div>
  );
}

function SelectionChartCard({ helper }: { helper: Extract<VisualHelper, { type: "selection-chart" }> }) {
  return (
    <div className="visual-card">
      <h3>{helper.title}</h3>
      <p>{helper.reason}</p>
      <a className="inline-action" href="/extracted/selection-chart-p01.png" target="_blank">
        Open selection chart
      </a>
      <small>
        Source: {helper.source} p.{helper.page}
      </small>
    </div>
  );
}

function ImageModal({ image, onClose }: { image: ManualImage; onClose: () => void }) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={image.caption} onClick={onClose}>
      <div className="page-modal" onClick={(event) => event.stopPropagation()}>
        <div className="modal-header">
          <div>
            <strong>{image.source}</strong>
            <span>
              Page {image.page} · {image.reason ?? image.caption}
            </span>
          </div>
          <button onClick={onClose} type="button">
            Close
          </button>
        </div>
        <img src={image.url} alt={image.caption} />
        <a href={image.url} target="_blank">
          Open page in new tab
        </a>
      </div>
    </div>
  );
}

function citationKey(citation: Citation) {
  return `${citation.source}-${citation.page}`.replace(/[^a-z0-9-]/gi, "-");
}

function imageKey(image: ManualImage) {
  return `${image.source}-${image.page}`.replace(/[^a-z0-9-]/gi, "-");
}
