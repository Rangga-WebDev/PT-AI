/** @format */
import "server-only";

import { MANDIRI_MODEL } from "@/lib/agents/engine";
import type { ExternalFailureCategory, FallbackReason, PreferredEngine } from "@/lib/agents/engine-diagnostics";
import { configuredModel, isProviderConfigured, providerMode, withProviderDeadline } from "./provider";

export type { FallbackReason } from "@/lib/agents/engine-diagnostics";

interface AgentExecution<T> {
  value: T;
  model: string;
  fallbackReason: FallbackReason | null;
  externalFailureCategory?: ExternalFailureCategory;
}

/** Inspect only structured status and exact internal codes, never SDK message text. */
function classifyFailure(error: unknown): ExternalFailureCategory {
  if (error instanceof Error) {
    if (error.message === "invalid_output") return "invalid_output";
    if (error.message === "untraceable_output") return "untraceable_output";
    if (error.message === "external_provider_timeout" || error.name === "TimeoutError" || error.name === "AbortError") return "timeout";
  }
  // Google GenAI ApiError exposes a numeric status. Do not guess from messages.
  const status = typeof error === "object" && error !== null && "status" in error
    ? error.status : undefined;
  if (status === 429) return "quota";
  if (status === 401 || status === 403) return "authorization";
  if (status === 404) return "model_unavailable";
  if (status === 400) return "invalid_request";
  if (typeof status === "number" && status >= 500 && status <= 599) return "unavailable";
  return "unknown";
}

/** No provider invocation without configuration. Do not retain raw provider errors/secrets. */
export async function executeAgent<T>(
  external: (signal: AbortSignal) => Promise<T>,
  local: () => T | Promise<T>,
  preferredEngine: PreferredEngine = "auto",
): Promise<AgentExecution<T>> {
  // Explicit choice takes precedence even over configured keys and test overrides.
  if (preferredEngine === "mandiri") {
    return { value: await local(), model: MANDIRI_MODEL, fallbackReason: "mandiri_selected" };
  }
  let fallbackReason: FallbackReason = providerMode() === "mandiri" ? "mandiri_selected" : "not_configured";
  let externalFailureCategory: ExternalFailureCategory | undefined;
  if (isProviderConfigured()) {
    try {
      const value = await withProviderDeadline(external);
      return { value, model: configuredModel(), fallbackReason: null };
    } catch (error) {
      externalFailureCategory = classifyFailure(error);
      fallbackReason = error instanceof Error && error.message === "external_provider_timeout"
        ? "external_timeout" : "external_rejected";
    }
  }
  return {
    value: await local(), model: MANDIRI_MODEL, fallbackReason,
    ...(externalFailureCategory ? { externalFailureCategory } : {}),
  };
}