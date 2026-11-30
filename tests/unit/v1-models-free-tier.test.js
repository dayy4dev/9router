import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getProviderConnections: vi.fn(),
  getCombos: vi.fn(),
  getCustomModels: vi.fn(),
  getModelAliases: vi.fn(),
  getStudioModels: vi.fn(),
  getDisabledModels: vi.fn(),
  fetchSuggestedModelsServer: vi.fn(),
}));

vi.mock("@/lib/localDb", () => ({
  getProviderConnections: mocks.getProviderConnections,
  getCombos: mocks.getCombos,
  getCustomModels: mocks.getCustomModels,
  getModelAliases: mocks.getModelAliases,
  getStudioModels: mocks.getStudioModels,
}));

vi.mock("@/lib/disabledModelsDb", () => ({
  getDisabledModels: mocks.getDisabledModels,
}));

vi.mock("@/app/api/providers/suggested-models/filters.js", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    fetchSuggestedModelsServer: mocks.fetchSuggestedModelsServer,
  };
});

const { GET, buildModelsList } = await import("../../src/app/api/v1/models/route.js");

describe("GET /api/v1/models free-tier tagging", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getProviderConnections.mockResolvedValue([
      { id: "c1", provider: "openai", isActive: true, apiKey: "sk-test", providerSpecificData: {} },
    ]);
    mocks.getCombos.mockResolvedValue([]);
    mocks.getCustomModels.mockResolvedValue([]);
    mocks.getModelAliases.mockResolvedValue({});
    mocks.getStudioModels.mockResolvedValue([]);
    mocks.getDisabledModels.mockResolvedValue({});
    mocks.fetchSuggestedModelsServer.mockResolvedValue([]);
  });

  it("returns 200 without ReferenceError and tags no-auth and live free models", async () => {
    mocks.fetchSuggestedModelsServer.mockResolvedValue([
      { id: "live-demo-free", name: "Live Demo Free", isFree: true },
    ]);

    const req = new Request("http://localhost/api/v1/models", {
      headers: { "x-9r-cli-token": "test-cli-token" },
    });
    const res = await GET(req);
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.object).toBe("list");
    expect(Array.isArray(body.data)).toBe(true);

    const staticFree = body.data.find((m) => m.id.endsWith("/big-pickle"));
    expect(staticFree).toMatchObject({ isFree: true, is_free: true });

    const liveFree = body.data.find((m) => m.id.endsWith("/live-demo-free"));
    expect(liveFree).toMatchObject({ isFree: true, is_free: true });
  });

  it("tags connection-backed free models without tagging paid models", async () => {
    mocks.getCustomModels.mockResolvedValue([
      { id: "demo-free", name: "Demo Free", providerAlias: "openai" },
    ]);

    const list = await buildModelsList(["llm"], { skipDynamicFetch: true });
    const freeEntry = list.find((m) => m.id === "openai/demo-free");
    expect(freeEntry).toMatchObject({ isFree: true, is_free: true });

    const paidEntry = list.find((m) => m.id === "openai/gpt-4o");
    expect(paidEntry).toBeDefined();
    expect(paidEntry.isFree).toBeUndefined();
    expect(paidEntry.is_free).toBeUndefined();
  });
});
