/** @format */
import "server-only";

import { MANDIRI_MODEL } from "@/lib/agents/engine";
import { configuredModel, isProviderConfigured, providerMode, withProviderDeadline } from "./provider";

export type FallbackReason = "not_configured" | "mandiri_selected" | "external_rejected" | "external_timeout";

/** No provider invocation without configuration. Do not retain raw provider errors/secrets. */
export async function executeAgent<T>(external: (signal: AbortSignal) => Promise<T>, local: () => T | Promise<T>) {
  let fallbackReason: FallbackReason = providerMode() === "mandiri" ? "mandiri_selected" : "not_configured";
  if (isProviderConfigured()) {
    try {
      const value = await withProviderDeadline(external);
      return { value, model: configuredModel(), fallbackReason: null };
    } catch (error) {
      fallbackReason = error instanceof Error && error.message === "external_provider_timeout"
        ? "external_timeout" : "external_rejected";
    }
  }
  return { value: await local(), model: MANDIRI_MODEL, fallbackReason };
}