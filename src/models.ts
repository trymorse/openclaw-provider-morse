import type { ProviderRuntimeModel } from "openclaw/plugin-sdk/plugin-entry";
/**
 * Morse model catalog, compat metadata, and live row projection.
 */
import {
  buildManifestModelProviderConfig,
  readManifestProviderDefaultModelRef,
} from "openclaw/plugin-sdk/provider-catalog-shared";
import type {
  ModelCompatConfig,
  ModelDefinitionConfig,
} from "openclaw/plugin-sdk/provider-model-shared";
import manifest from "../openclaw.plugin.json" with { type: "json" };

const MORSE_MANIFEST_CATALOG = manifest.modelCatalog.providers.morse;
const DEFAULT_CONTEXT_WINDOW = 128_000;
const DEFAULT_MAX_TOKENS = 8_192;
// Upper bound for the per-request output cap OpenClaw sends; Morse lists up to 1M output tokens.
const MAX_OUTPUT_TOKENS = 65_536;

// Morse lists `max_tokens` (not `max_completion_tokens`) in every model's supported_parameters.
const MORSE_MODEL_COMPAT: ModelCompatConfig = {
  supportsStore: false,
  supportsDeveloperRole: false,
  supportsUsageInStreaming: true,
  supportsTools: true,
  maxTokensField: "max_tokens",
};

/** Base URL for Morse's OpenAI-compatible inference API. */
export const MORSE_BASE_URL = MORSE_MANIFEST_CATALOG.baseUrl;
/** Default Morse model id used for onboarding. */
export const MORSE_DEFAULT_MODEL_ID = MORSE_MANIFEST_CATALOG.defaultModel;
/** Default Morse model ref used for onboarding. */
export const MORSE_DEFAULT_MODEL_REF = readManifestProviderDefaultModelRef(manifest, "morse")!;
/** Bundled fallback rows for Morse models available at release time. */
export const MORSE_MODEL_CATALOG = MORSE_MANIFEST_CATALOG.models;

/** Builds the network-free fallback catalog. */
export function buildStaticMorseModels(): ModelDefinitionConfig[] {
  return buildManifestModelProviderConfig({
    providerId: "morse",
    catalog: MORSE_MANIFEST_CATALOG,
  }).models.map((normalized) => ({
    ...normalized,
    compat: { ...MORSE_MODEL_COMPAT, ...normalized.compat },
  }));
}

type MorseLiveModelTier = {
  context_tokens?: unknown;
  max_output_tokens?: unknown;
  price?: unknown;
};

type MorseLiveModelRow = {
  id?: unknown;
  object?: unknown;
  type?: unknown;
  label?: unknown;
  input_modalities?: unknown;
  reasoning_efforts?: unknown;
  supported_parameters?: unknown;
  tiers?: unknown;
};

function readPositiveInteger(value: unknown): number | undefined {
  const number = typeof value === "number" ? value : Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : undefined;
}

function readStringList(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }
  return value.filter((entry): entry is string => typeof entry === "string" && entry.length > 0);
}

/**
 * Morse publishes prices as integer micro-dollars per 1M tokens
 * (`*_micros_per_mtok`); convert them to dollars per 1M tokens.
 */
function readMorsePricing(value: unknown): {
  input?: number;
  output?: number;
  cacheRead?: number;
} {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  const pricing = value as Record<string, unknown>;
  const readPrice = (raw: unknown): number | undefined => {
    if (typeof raw !== "number" || !Number.isFinite(raw) || raw < 0) {
      return undefined;
    }
    return raw / 1_000_000;
  };
  return {
    input: readPrice(pricing.prompt_micros_per_mtok),
    output: readPrice(pricing.completion_micros_per_mtok),
    cacheRead: readPrice(pricing.cached_prompt_micros_per_mtok),
  };
}

function readDefaultTier(value: unknown): MorseLiveModelTier {
  if (!Array.isArray(value)) {
    return {};
  }
  const [first] = value;
  return first && typeof first === "object" && !Array.isArray(first)
    ? (first as MorseLiveModelTier)
    : {};
}

function projectLiveModel(
  row: MorseLiveModelRow,
  fallback: ModelDefinitionConfig | undefined,
): ModelDefinitionConfig | undefined {
  if (row.object !== undefined && row.object !== "model") {
    return undefined;
  }
  // Only chat models surface in OpenClaw's model picker.
  if (row.type !== undefined && row.type !== "chat") {
    return undefined;
  }
  const id = typeof row.id === "string" ? row.id.trim() : "";
  if (!id) {
    return undefined;
  }

  const tier = readDefaultTier(row.tiers);
  const pricing = readMorsePricing(tier.price);
  const modalities = readStringList(row.input_modalities);
  const efforts = readStringList(row.reasoning_efforts);
  const parameters = readStringList(row.supported_parameters);
  const input: ModelDefinitionConfig["input"] = modalities
    ? modalities.includes("image")
      ? ["text", "image"]
      : ["text"]
    : (fallback?.input ?? ["text"]);
  const reasoning = efforts ? efforts.length > 0 : (fallback?.reasoning ?? false);
  const maxOutput = readPositiveInteger(tier.max_output_tokens);
  return {
    id,
    name: typeof row.label === "string" && row.label.trim() ? row.label.trim() : (fallback?.name ?? id),
    reasoning,
    input,
    cost: {
      input: pricing.input ?? fallback?.cost.input ?? 0,
      output: pricing.output ?? fallback?.cost.output ?? 0,
      cacheRead: pricing.cacheRead ?? fallback?.cost.cacheRead ?? 0,
      cacheWrite: fallback?.cost.cacheWrite ?? 0,
    },
    contextWindow:
      readPositiveInteger(tier.context_tokens) ?? fallback?.contextWindow ?? DEFAULT_CONTEXT_WINDOW,
    maxTokens: maxOutput
      ? Math.min(maxOutput, MAX_OUTPUT_TOKENS)
      : (fallback?.maxTokens ?? DEFAULT_MAX_TOKENS),
    compat: {
      ...MORSE_MODEL_COMPAT,
      ...fallback?.compat,
      ...(parameters ? { supportsTools: parameters.includes("tools") } : {}),
      ...(efforts
        ? {
            supportsReasoningEffort: efforts.length > 0,
            ...(efforts.length > 0 ? { supportedReasoningEfforts: efforts } : {}),
          }
        : {}),
    },
  };
}

/** Projects Morse's `/models` response into OpenClaw model rows. */
export function projectMorseLiveModels(rows: readonly unknown[]): ModelDefinitionConfig[] {
  const fallbacks = new Map(buildStaticMorseModels().map((model) => [model.id, model]));
  const seen = new Set<string>();
  const models: ModelDefinitionConfig[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object" || Array.isArray(row)) {
      continue;
    }
    const model = projectLiveModel(
      row as MorseLiveModelRow,
      fallbacks.get(String((row as MorseLiveModelRow).id)),
    );
    if (!model || seen.has(model.id)) {
      continue;
    }
    seen.add(model.id);
    models.push(model);
  }
  return models;
}

/** Resolves a forward-compatible Morse model id not yet in the bundled catalog. */
export function resolveMorseDynamicModel(
  modelId: string,
  baseUrl?: string,
): ProviderRuntimeModel | undefined {
  const id = modelId.trim();
  if (!id || MORSE_MODEL_CATALOG.some((model) => model.id === id)) {
    return undefined;
  }
  const resolvedBaseUrl = baseUrl?.trim() || MORSE_BASE_URL;
  return {
    id,
    name: id,
    provider: "morse",
    api: "openai-completions" as const,
    baseUrl: resolvedBaseUrl,
    reasoning: false,
    input: ["text"] as Array<"text" | "image">,
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    contextWindow: DEFAULT_CONTEXT_WINDOW,
    maxTokens: DEFAULT_MAX_TOKENS,
    compat: { ...MORSE_MODEL_COMPAT },
  };
}
