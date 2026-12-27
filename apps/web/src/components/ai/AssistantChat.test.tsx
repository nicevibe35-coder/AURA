import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AssistantChat } from "./AssistantChat";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("AssistantChat", () => {
  it("sends the supplied engine report and renders the structured explanation", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(json(200, {
      report_type: "analysis",
      response: {
        explanation: "This report contains one completed test result.",
        findings: [{ title: "Trade count", detail: "The supplied report lists 24 trades.", evidence_fields: ["metrics.total_trades"] }],
        caveats: ["A backtest does not establish future performance."],
      },
    }));
    const report = { metrics: { total_trades: 24 } };
    render(<AssistantChat initialReportType="analysis" report={report} />);

    await userEvent.type(screen.getByRole("textbox", { name: "Your question" }), "Explain the trade count.");
    await userEvent.click(screen.getByRole("button", { name: "Ask AURA AI" }));

    expect(await screen.findByText("This report contains one completed test result.")).toBeInTheDocument();
    expect(screen.getByText(/metrics.total_trades/)).toBeInTheDocument();
    const body = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string);
    expect(body.report_type).toBe("analysis");
    expect(body.report_context).toEqual(report);
    expect(body.messages[0]).toEqual({ role: "user", content: "Explain the trade count." });
  });

  it("validates pasted report JSON before sending", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch");
    render(<AssistantChat initialReportType="walk_forward" />);
    fireEvent.change(screen.getByRole("textbox", { name: "Report context (optional JSON)" }), { target: { value: "{not json" } });
    await userEvent.type(screen.getByRole("textbox", { name: "Your question" }), "Explain this report.");
    await userEvent.click(screen.getByRole("button", { name: "Ask AURA AI" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("valid JSON object");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows provider and rate-limit errors and keeps the question available", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(json(429, { error: "rate_limited", message: "Wait a minute before trying again." }));
    render(<AssistantChat />);
    const question = screen.getByRole("textbox", { name: "Your question" });
    await userEvent.type(question, "Explain a drawdown.");
    fireEvent.submit(question.closest("form")!);

    expect(await screen.findByRole("alert")).toHaveTextContent("Wait a minute");
    expect(question).toHaveValue("Explain a drawdown.");
  });
});
