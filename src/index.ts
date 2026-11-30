/** Morse provider plugin entrypoint. */
import { readConfiguredProviderCatalogEntries } from "openclaw/plugin-sdk/provider-catalog-shared";
import { defineSingleProviderPluginEntry } from "openclaw/plugin-sdk/provider-entry";
import { buildProviderReplayFamilyHooks } from "openclaw/plugin-sdk/provider-model-shared";
import { buildProviderToolCompatFamilyHooks } from "openclaw/plugin-sdk/provider-tools";
import type { OpenClawPluginDefinition } from "openclaw/plugin-sdk/plugin-entry";
import manifest from "../openclaw.plugin.json" with { type: "json" };
import { projectMorseLiveModels, resolveMorseDynamicModel } from "./models.js";
import { applyMorseConfig } from "./onboard.js";
import { buildStaticMorseProvider } from "./provider-catalog.js";

const PROVIDER_ID = "morse";

const morsePlugin: OpenClawPluginDefinition = defineSingleProviderPluginEntry({
  id: PROVIDER_ID,
  name: "Morse Provider",
  description: "Morse private inference provider plugin",
  manifest,
  provider: {
    label: "Morse",
    docsPath: "/providers/morse",
    manifestAuth: {
      applyConfig: applyMorseConfig,
      noteTitle: "Morse",
      noteMessage: [
        "Morse serves open-weight models behind one private, OpenAI-compatible API that keeps no prompt and no response.",
        "Create an API key at: https://console.trymorse.ai",
      ].join("\n"),
    },
    catalog: {
      buildProvider: buildStaticMorseProvider,
      buildStaticProvider: buildStaticMorseProvider,
      allowExplicitBaseUrl: true,
      liveModelDiscovery: {
        timeoutMs: 10_000,
        ttlMs: 5 * 60 * 1000,
        projectRows: projectMorseLiveModels,
      },
    },
    augmentModelCatalog: ({ config }) =>
      readConfiguredProviderCatalogEntries({
        config,
        providerId: PROVIDER_ID,
      }),
    resolveDynamicModel: ({ modelId, providerConfig }) => {
      const baseUrl =
        typeof providerConfig?.baseUrl === "string" ? providerConfig.baseUrl : undefined;
      return resolveMorseDynamicModel(modelId, baseUrl);
    },
    ...buildProviderReplayFamilyHooks({
      family: "openai-compatible",
      dropReasoningFromHistory: false,
    }),
    ...buildProviderToolCompatFamilyHooks("openai"),
  },
});

export default morsePlugin;
