import { describe, expect, it, vi } from "vitest";
import { ApiError, api, describeError } from "./api";

const reply = (status: number, body: unknown) => new Response(body === null ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("api client", () => {
  it("returns parsed JSON and sends no auth header in demo mode", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(reply(200, { ok: 1 }));
    expect(await api("/x")).toEqual({ ok: 1 });
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined();
  });
  it("sends JSON bodies with a content type", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(reply(201, {}));
    await api("/x", { method: "POST", json: { a: 1 } });
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(init.body).toBe('{"a":1}');
    expect((init.headers as Record<string, string>)["Content-Type"]).toBe("application/json");
  });
  it("turns an API error body into a readable ApiError", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(reply(422, { error: "validation_error", message: "Some fields are invalid.", issues: [{ field: "risk_pct", message: "must be <= 10" }] }));
    const err = (await api("/x").catch((e) => e)) as ApiError;
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(422);
    expect(describeError(err)).toContain("risk_pct: must be <= 10");
  });
  it("explains when the API cannot be reached", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Failed to fetch"));
    const err = (await api("/x").catch((e) => e)) as ApiError;
    expect(err.status).toBe(0);
    expect(describeError(err)).toMatch(/Cannot reach the AURA API/);
  });
  it("handles 204 with no body and non-JSON errors", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(null, { status: 204 }));
    expect(await api("/x", { method: "DELETE" })).toBeUndefined();
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response("<html>bad gateway</html>", { status: 502 }));
    expect(describeError(await api("/x").catch((e) => e))).toBe("Request failed (502)");
  });
  it("never shows raw non-API errors", () => {
    expect(describeError(new Error("secret stack detail"))).toBe("Something went wrong.");
  });
});
