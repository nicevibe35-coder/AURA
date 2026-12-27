"use client";

import { useState, type FormEvent } from "react";
import { Button, Card, Notice, SectionTitle } from "@/components/ui/primitives";
import { Select, Textarea } from "@/components/ui/Form";
import { api, describeError } from "@/lib/api";

export type AIReportType = "general" | "analysis" | "optimisation" | "walk_forward" | "parameter_stability";

type Finding = { title: string; detail: string; evidence_fields: string[] };
type Explanation = { explanation: string; findings: Finding[]; caveats: string[] };
type ChatEntry = { role: "user" | "assistant"; content: string; response?: Explanation };
type AssistantChatProps = {
  initialReportType?: AIReportType;
  report?: Record<string, unknown>;
};

const reportOptions = [
  { value: "general", label: "General research question" },
  { value: "analysis", label: "Backtest / analysis report" },
  { value: "optimisation", label: "Train/test optimisation report" },
  { value: "walk_forward", label: "Walk-forward report" },
  { value: "parameter_stability", label: "Parameter stability report" },
];

export function AssistantChat({ initialReportType = "general", report }: AssistantChatProps) {
  const [reportType, setReportType] = useState<AIReportType>(initialReportType);
  const [reportJson, setReportJson] = useState("");
  const [messages, setMessages] = useState<ChatEntry[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function send(event: FormEvent) {
    event.preventDefault();
    const question = draft.trim();
    if (!question || busy) return;

    let reportContext = report;
    if (!reportContext && reportJson.trim()) {
      try {
        const parsed: unknown = JSON.parse(reportJson);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          throw new Error("Report context must be a JSON object.");
        }
        reportContext = parsed as Record<string, unknown>;
      } catch {
        setError("Enter a valid JSON object for the report context.");
        return;
      }
    }

    setBusy(true);
    setError("");
    try {
      const history = messages.slice(-4).map(({ role, content }) => ({ role, content }));
      const result = await api<{ response: Explanation }>("/api/ai/explain", {
        method: "POST",
        json: {
          report_type: reportType,
          report_context: reportContext ?? null,
          messages: [...history, { role: "user", content: question }],
        },
      });
      setMessages((current) => [
        ...current,
        { role: "user", content: question },
        { role: "assistant", content: JSON.stringify(result.response), response: result.response },
      ]);
      setDraft("");
    } catch (cause) {
      setError(describeError(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <SectionTitle title="AURA AI assistant" />
      <div className="space-y-4">
        {!report && (
          <>
            <Select
              label="What would you like explained?"
              value={reportType}
              onChange={(event) => setReportType(event.target.value as AIReportType)}
              options={reportOptions}
            />
            <Textarea
              label="Report context (optional JSON)"
              value={reportJson}
              onChange={(event) => setReportJson(event.target.value)}
              maxLength={20_000}
              placeholder='Paste an existing report, for example {"metrics": {...}}'
              hint="Only explain results that you provide. AURA does not currently generate walk-forward or parameter-stability reports."
            />
          </>
        )}
        {report && (
          <p className="text-xs text-ink-3">
            Using the existing {reportType === "analysis" ? "Python engine" : "Python optimiser"} report. Gemini explains these supplied results; it does not rerun the engine.
          </p>
        )}

        <div aria-live="polite" className="max-h-[28rem] space-y-3 overflow-y-auto">
          {messages.map((message, index) => (
            <article key={`${index}-${message.role}`} className={message.role === "user" ? "ml-8 rounded-xl bg-glass-strong p-3" : "mr-4 rounded-xl border border-line p-3"}>
              <p className="mb-1 text-[11px] font-semibold text-ink-3">{message.role === "user" ? "You" : "AURA AI"}</p>
              {message.response ? (
                <div className="space-y-3 text-[13px] leading-relaxed">
                  <p className="whitespace-pre-wrap">{message.response.explanation}</p>
                  {message.response.findings.length > 0 && (
                    <ul className="space-y-2">
                      {message.response.findings.map((finding, findingIndex) => (
                        <li key={`${finding.title}-${findingIndex}`}>
                          <strong>{finding.title}.</strong> {finding.detail}
                          {finding.evidence_fields.length > 0 && (
                            <span className="mt-1 block text-xs text-ink-3">Report fields: {finding.evidence_fields.join(", ")}</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                  {message.response.caveats.length > 0 && (
                    <ul className="list-disc space-y-1 pl-5 text-xs text-ink-3">
                      {message.response.caveats.map((caveat, caveatIndex) => <li key={`${caveat}-${caveatIndex}`}>{caveat}</li>)}
                    </ul>
                  )}
                </div>
              ) : <p className="whitespace-pre-wrap text-[13px] leading-relaxed">{message.content}</p>}
            </article>
          ))}
          {busy && <p role="status" className="text-xs text-ink-3">Gemini is preparing an explanation…</p>}
        </div>

        {error && <Notice tone="loss"><span role="alert">{error}</span></Notice>}
        <form onSubmit={send} className="space-y-2">
          <Textarea
            label="Your question"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={2_000}
            required
            placeholder="Ask about the supplied report or a research concept…"
          />
          <div className="flex justify-end">
            <Button type="submit" variant="primary" disabled={busy || !draft.trim()}>
              {busy ? "Gemini is responding…" : "Ask AURA AI"}
            </Button>
          </div>
        </form>
        <p className="text-[11px] text-ink-3">Research explanation only—not market data, a new test, trading advice, or an order. Your report is sent to Google Gemini by the backend.</p>
      </div>
    </Card>
  );
}
