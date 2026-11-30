// Morse tests cover index plugin behavior.
import { resolveAgentModelPrimaryValue } from "openclaw/plugin-sdk/provider-onboard";
import { describe, expect, it } from "vitest";
import morsePlugin from "../src/index.js";
import { applyMorseConfig } from "../src/onboard.js";
import {
  registerSingleProviderPlugin,
  runSingleProviderCatalog,
} from "./helpers/provider-model-test-helpers.js";

const TEST_VALUE = "resolved-marker";

describe("Morse provider registration", () => {
  it("registers authenticated live and network-free static catalogs", async () => {
    const provider = await registerSingleProviderPlugin(morsePlugin);
    const choice = provider.auth.find((method) => method.id === "api-key");
    const catalog = await runSingleProviderCatalog(provider, {
      resolveProviderApiKey: () => ({ apiKey: TEST_VALUE }),
      resolveProviderAuth: () => ({
        apiKey: TEST_VALUE,
        discoveryApiKey: undefined,
        mode: "api_key",
        source: "env",
      }),
    });

    expect(provider).toMatchObject({
      id: "morse",
      label: "Morse",
      docsPath: "/providers/morse",
      envVars: ["MORSE_API_KEY"],
      resolveDynamicModel: expect.any(Function),
    });
    expect(choice?.id).toBe("api-key");
    expect(
      provider.resolveDynamicModel?.({
        provider: "morse",
        modelId: "future/model",
        providerConfig: { baseUrl: "https://inference.example/v1" },
      } as never),
    ).toMatchObject({
      id: "future/model",
      baseUrl: "https://inference.example/v1",
    });
    expect(resolveAgentModelPrimaryValue(applyMorseConfig({}).agents?.defaults?.model)).toBe(
      "morse/deepseek/deepseek-v4.1-flash",
    );
    expect(catalog).toMatchObject({
      apiKey: TEST_VALUE,
      baseUrl: "https://inference.trymorse.ai/v1",
      api: "openai-completions",
    });
    expect(catalog.models).toHaveLength(13);
    expect(provider.staticCatalog).toBeDefined();
    expect(
      provider.buildReplayPolicy?.({
        modelApi: "openai-completions",
        modelId: "z-ai/glm-5.3",
      } as never)?.dropReasoningFromHistory,
    ).not.toBe(true);
  });

  it("writes the Morse provider and default model during onboarding", () => {
    const cfg = applyMorseConfig({});
    const provider = cfg.models?.providers?.morse;

    expect(provider).toMatchObject({
      baseUrl: "https://inference.trymorse.ai/v1",
      api: "openai-completions",
    });
    expect(provider?.models?.map((model) => model.id)).toContain("deepseek/deepseek-v4.1-flash");
  });
});
