/** Morse onboarding config helpers. */
import {
  createModelCatalogPresetAppliers,
  type OpenClawConfig,
} from "openclaw/plugin-sdk/provider-onboard";
import { buildStaticMorseModels, MORSE_BASE_URL, MORSE_DEFAULT_MODEL_REF } from "./models.js";

const morsePresetAppliers = createModelCatalogPresetAppliers({
  primaryModelRef: MORSE_DEFAULT_MODEL_REF,
  resolveParams: (_cfg: OpenClawConfig) => ({
    providerId: "morse",
    api: "openai-completions",
    baseUrl: MORSE_BASE_URL,
    catalogModels: buildStaticMorseModels(),
  }),
});

/** Applies Morse's provider catalog and default model. */
export function applyMorseConfig(cfg: OpenClawConfig): OpenClawConfig {
  return morsePresetAppliers.applyConfig(cfg);
}
