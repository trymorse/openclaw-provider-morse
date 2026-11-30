/** Morse static provider catalog builder. */
import type { ModelProviderConfig } from "openclaw/plugin-sdk/provider-model-shared";
import { buildStaticMorseModels, MORSE_BASE_URL } from "./models.js";

/** Builds Morse's network-free fallback provider catalog. */
export function buildStaticMorseProvider(): ModelProviderConfig {
  return {
    baseUrl: MORSE_BASE_URL,
    api: "openai-completions",
    models: buildStaticMorseModels(),
  };
}
