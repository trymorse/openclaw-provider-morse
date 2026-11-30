// Morse tests cover model catalog and live projection behavior.
import {
  buildOpenAICompatibleLiveModelProviderConfig,
  clearLiveCatalogCacheForTests,
  type LiveModelCatalogFetchGuard,
} from "openclaw/plugin-sdk/provider-catalog-live-runtime";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildStaticMorseModels,
  projectMorseLiveModels,
  resolveMorseDynamicModel,
  MORSE_DEFAULT_MODEL_REF,
  MORSE_MODEL_CATALOG,
} from "../src/models.js";

const TEST_VALUE = "fixture";

async function buildLiveMorseModels(params: {
  discoveryApiKey: string;
  fetchGuard: LiveModelCatalogFetchGuard;
}) {
  const provider = await buildOpenAICompatibleLiveModelProviderConfig({
    providerId: "morse",
    providerConfig: {
      baseUrl: "https://inference.trymorse.ai/v1",
      api: "openai-completions",
      models: buildStaticMorseModels(),
    },
    discoveryApiKey: params.discoveryApiKey,
    fetchGuard: params.fetchGuard,
    modelDiscovery: {
      timeoutMs: 10_000,
      ttlMs: 5 * 60 * 1000,
      projectRows: projectMorseLiveModels,
    },
  });
  return provider.models;
}

function liveRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "z-ai/glm-5.3",
    object: "model",
    type: "chat",
    label: "GLM 5.3",
    input_modalities: null,
    reasoning_efforts: ["low", "high", "max"],
    supported_parameters: ["max_tokens", "temperature", "tools", "tool_choice", "reasoning_effort"],
    tiers: [
      {
        tier: "private",
        retention: "zdr",
        context_tokens: 1_048_576,
        max_output_tokens: 1_048_575,
        price: {
          prompt_micros_per_mtok: 1_400_000,
          cached_prompt_micros_per_mtok: 260_000,
          completion_micros_per_mtok: 4_400_000,
        },
      },
    ],
    ...overrides,
  };
}

describe("Morse model catalog", () => {
  beforeEach(() => {
    clearLiveCatalogCacheForTests();
  });

  it("ships the curated Morse catalog with DeepSeek V4.1 Flash as the default", () => {
    const models = buildStaticMorseModels();

    expect(MORSE_DEFAULT_MODEL_REF).toBe("morse/deepseek/deepseek-v4.1-flash");
    expect(models).toHaveLength(13);
    expect(models.map((model) => model.id)).toEqual(MORSE_MODEL_CATALOG.map((model) => model.id));
    expect(models.find((model) => model.id === "deepseek/deepseek-v4.1-flash")).toMatchObject({
      reasoning: true,
      input: ["text", "image"],
      contextWindow: 1_048_576,
      maxTokens: 65_536,
      cost: { input: 0.3, output: 1.2, cacheRead: 0.006, cacheWrite: 0 },
      compat: {
        supportsStore: false,
        supportsDeveloperRole: false,
        supportsUsageInStreaming: true,
        supportsTools: true,
        maxTokensField: "max_tokens",
        supportsReasoningEffort: true,
        supportedReasoningEfforts: ["none", "low", "high", "max"],
      },
    });
    expect(models.find((model) => model.id === "qwen/qwen3-coder")).toMatchObject({
      reasoning: false,
      input: ["text"],
      contextWindow: 262_144,
      cost: { input: 0.375, output: 1.25, cacheRead: 0.125, cacheWrite: 0 },
      compat: { supportsReasoningEffort: false },
    });
  });

  it("projects live rows with micro-dollar pricing, vision, tools, and reasoning levels", () => {
    const models = projectMorseLiveModels([
      liveRow(),
      liveRow({
        id: "google/gemma-3-27b-it",
        label: "Gemma 3 27B",
        input_modalities: ["text", "image"],
        reasoning_efforts: [],
        supported_parameters: ["max_tokens", "temperature"],
        tiers: [
          {
            context_tokens: 131_072,
            max_output_tokens: 16_384,
            price: {
              prompt_micros_per_mtok: 100_000,
              cached_prompt_micros_per_mtok: 100_000,
              completion_micros_per_mtok: 200_000,
            },
          },
        ],
      }),
      liveRow(),
      liveRow({ id: "embedding/model", type: "embedding" }),
      liveRow({ id: "ignored", object: "not-a-model" }),
      { object: "model", type: "chat" },
    ]);

    expect(models).toHaveLength(2);
    expect(models[0]).toMatchObject({
      id: "z-ai/glm-5.3",
      name: "GLM 5.3",
      reasoning: true,
      input: ["text"],
      contextWindow: 1_048_576,
      maxTokens: 65_536,
      cost: { input: 1.4, output: 4.4, cacheRead: 0.26, cacheWrite: 0 },
      compat: {
        supportsTools: true,
        supportsReasoningEffort: true,
        supportedReasoningEfforts: ["low", "high", "max"],
        maxTokensField: "max_tokens",
      },
    });
    expect(models[1]).toMatchObject({
      id: "google/gemma-3-27b-it",
      name: "Gemma 3 27B",
      reasoning: false,
      input: ["text", "image"],
      contextWindow: 131_072,
      maxTokens: 16_384,
      cost: { input: 0.1, output: 0.2, cacheRead: 0.1, cacheWrite: 0 },
      compat: { supportsTools: false, supportsReasoningEffort: false },
    });
  });

  it("falls back to bundled metadata when live fields are missing", () => {
    const [projected] = projectMorseLiveModels([
      { id: "deepseek/deepseek-v4.1-flash", object: "model", type: "chat" },
    ]);

    expect(projected).toMatchObject({
      name: "DeepSeek V4.1 Flash",
      reasoning: true,
      input: ["text", "image"],
      contextWindow: 1_048_576,
      maxTokens: 65_536,
      cost: { input: 0.3, output: 1.2, cacheRead: 0.006, cacheWrite: 0 },
    });
  });

  it("sends the key on live discovery and does not cache unusable rows", async () => {
    const release = vi.fn(async () => undefined);
    const fetchGuard: LiveModelCatalogFetchGuard = vi
      .fn()
      .mockImplementationOnce(async () => ({
        response: Response.json({ data: [{ object: "not-a-model" }] }),
        finalUrl: "https://inference.trymorse.ai/v1/models",
        release,
      }))
      .mockImplementationOnce(async () => ({
        response: Response.json({ object: "list", data: [liveRow()] }),
        finalUrl: "https://inference.trymorse.ai/v1/models",
        release,
      }));

    await expect(
      buildLiveMorseModels({ discoveryApiKey: TEST_VALUE, fetchGuard }),
    ).resolves.toHaveLength(13);
    await expect(
      buildLiveMorseModels({ discoveryApiKey: TEST_VALUE, fetchGuard }),
    ).resolves.toEqual([
      expect.objectContaining({
        id: "z-ai/glm-5.3",
        contextWindow: 1_048_576,
        maxTokens: 65_536,
      }),
    ]);

    expect(fetchGuard).toHaveBeenCalledTimes(2);
    const headers = vi.mocked(fetchGuard).mock.calls[0]?.[0].init?.headers;
    expect(headers).toBeInstanceOf(Headers);
    if (!(headers instanceof Headers)) {
      throw new Error("expected fetch headers");
    }
    expect(headers.get("Authorization")).toBe(`Bearer ${TEST_VALUE}`);
    expect(release).toHaveBeenCalledTimes(2);
  });

  it("resolves future model ids without shadowing bundled rows", () => {
    expect(resolveMorseDynamicModel("z-ai/glm-5.3")).toBeUndefined();
    expect(resolveMorseDynamicModel("future/model")).toMatchObject({
      id: "future/model",
      provider: "morse",
      api: "openai-completions",
      baseUrl: "https://inference.trymorse.ai/v1",
      compat: { supportsTools: true, maxTokensField: "max_tokens" },
    });
  });
});
