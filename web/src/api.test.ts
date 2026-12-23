import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, request, setOnUnauthorized, withProject } from "./api";

const reply = (status: number, body: unknown) =>
  vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));

afterEach(() => vi.unstubAllGlobals());

describe("request", () => {
  it("401 chama onUnauthorized e rejeita", async () => {
    const on = vi.fn();
    setOnUnauthorized(on);
    vi.stubGlobal("fetch", reply(401, { error: "unauthorized", detail: "sem sessão" }));
    await expect(request("/me")).rejects.toBeInstanceOf(ApiError);
    expect(on).toHaveBeenCalledOnce();
  });

  it("erro JSON vira ApiError com detail", async () => {
    setOnUnauthorized(vi.fn());
    vi.stubGlobal("fetch", reply(400, { error: "invalid", detail: "q vazio" }));
    await expect(request("/search")).rejects.toMatchObject({ code: "invalid", detail: "q vazio" });
  });

  it("401 em /login não chama onUnauthorized e rejeita com o detail", async () => {
    const on = vi.fn();
    setOnUnauthorized(on);
    vi.stubGlobal("fetch", reply(401, { error: "unauthorized", detail: "Token inválido." }));
    await expect(request("/login")).rejects.toMatchObject({ detail: "Token inválido." });
    expect(on).not.toHaveBeenCalled();
  });

  it("mutação sem corpo (DELETE, POST de token) manda Content-Type JSON", async () => {
    const f = reply(200, {});
    vi.stubGlobal("fetch", f);
    await request("/agents/a", { method: "DELETE" });
    await request("/agents/a/token", { method: "POST" });
    for (const c of f.mock.calls) expect(new Headers(c[1].headers).get("Content-Type")).toBe("application/json");
  });

  it("prefixa /admin/api e devolve o JSON", async () => {
    const f = reply(200, { agent_id: "a", role: "global" });
    vi.stubGlobal("fetch", f);
    expect(await request("/me")).toEqual({ agent_id: "a", role: "global" });
    expect(f.mock.calls[0][0]).toBe("/admin/api/me");
    expect(f.mock.calls[0][1]).toMatchObject({ credentials: "same-origin" });
  });
});

describe("withProject", () => {
  it("memória sem projeto na metadata não vira null no grafo", () => {
    const g = withProject({ nodes: [{ id: "a", project: null }, { id: "b", project: "x" }], edges: [], clusters: [], total: 2 } as never);
    expect(g.nodes.map((n) => n.project)).toEqual(["sem projeto", "x"]);
  });
});
