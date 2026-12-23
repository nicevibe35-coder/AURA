import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/Toast";
import { EngineOrSample } from "./EngineOrSample";
import { StrategyPicker } from "./StrategyPicker";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("EngineOrSample", () => {
  it("shows start instructions when the API is offline and the sample view still works", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("offline"));
    render(<ToastProvider><EngineOrSample title="T" description="d" engine={<p>ENGINE</p>} sample={<p>SAMPLE VIEW</p>} /></ToastProvider>);
    expect(await screen.findByText(/The AURA API is not running/)).toBeInTheDocument();
    expect(screen.queryByText("ENGINE")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Sample preview" }));
    expect(screen.getByText("SAMPLE VIEW")).toBeInTheDocument();
  });
  it("shows the real engine view once /health answers", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(json(200, { status: "ok" }));
    render(<ToastProvider><EngineOrSample title="T" description="d" engine={<p>ENGINE</p>} sample={<p>SAMPLE VIEW</p>} /></ToastProvider>);
    expect(await screen.findByText("ENGINE")).toBeInTheDocument();
  });
});

describe("StrategyPicker", () => {
  const strategies = [{ id: "a1", name: "Alpha", market: "XAUUSD", version: 2, config: {} }];
  it("lists strategies with version", () => {
    render(<ToastProvider><StrategyPicker strategies={strategies} value="a1" onChange={() => {}} onCreated={() => {}} /></ToastProvider>);
    expect(screen.getByRole("option", { name: "Alpha (v2)" })).toBeInTheDocument();
  });
  it("posts the entered settings and reports the new id", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(json(201, { id: "new1" }));
    const onChange = vi.fn(), onCreated = vi.fn();
    render(<ToastProvider><StrategyPicker strategies={[]} value="" onChange={onChange} onCreated={onCreated} /></ToastProvider>);
    await userEvent.click(screen.getByRole("button", { name: /New engine strategy/ }));
    await userEvent.click(screen.getByRole("button", { name: "Save strategy" }));
    await waitFor(() => expect(onChange).toHaveBeenCalledWith("new1"));
    const body = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string);
    expect(body.market).toBe("XAUUSD");
    expect(body.config.setup.rr).toBe(2);
    expect(body.config.require_secondary_agreement).toBe(true);
    expect(onCreated).toHaveBeenCalled();
  });
  it("shows the server's validation message and does not select anything", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(json(422, { error: "invalid_request", message: "rr (1) cannot be below min_rr (2)" }));
    const onChange = vi.fn();
    render(<ToastProvider><StrategyPicker strategies={[]} value="" onChange={onChange} onCreated={() => {}} /></ToastProvider>);
    await userEvent.click(screen.getByRole("button", { name: /New engine strategy/ }));
    await userEvent.click(screen.getByRole("button", { name: "Save strategy" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("cannot be below min_rr");
    expect(onChange).not.toHaveBeenCalled();
  });
});
