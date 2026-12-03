/** @format */

import "server-only";

import { GoogleGenAI } from "@google/genai";

import { normalizeVector } from "@/lib/ai/vector";
import type { ProviderMode } from "@/lib/agents/catalog";

import { fakeProvider } from "./fake-provider";
import type { AiProvider } from "./types";

export type { AiProvider, GenerationResult, StructuredRequest } from "./types";

/**
 * Satu-satunya titik keluar ke penyedia AI (LOCK-TECH-022). Modul ini
 * `server-only`; memanggilnya dari Client Component akan gagal saat build.
 */

export const CHAT_MODEL = "gemini-3.5-flash-lite";
export const EMBEDDING_MODEL = "gemini-embedding-001";

/** Dikunci ke dimensi kolom source_chunks.embedding (DB-03). */
export const EMBEDDING_DIMENSIONS = 1536;
export const PROVIDER_TIMEOUT_MS = 30000;

function isTestRuntime(): boolean {
  return process.env["NODE_ENV"] === "test" ||
    (process.env["PINTARA_E2E_TEST"] === "1" && !process.env["VERCEL"]);
}

/** Configuration only; never claim a live provider connection was tested. */
export function providerMode(): ProviderMode {
  if (process.env["AI_PROVIDER_MODE"] === "mandiri") return "mandiri";
  if (process.env["AI_PROVIDER_MODE"] === "fake") return isTestRuntime() ? "simulation" : "mandiri";
  return process.env["GEMINI_API_KEY"]?.trim() ? "external" : "unconfigured";
}

export function isProviderConfigured(): boolean {
  return (isTestRuntime() && override !== null) || ["external", "simulation"].includes(providerMode());
}

let client: GoogleGenAI | null = null;
let clientKey: string | null = null;

function getClient(): GoogleGenAI {
  const apiKey = process.env["GEMINI_API_KEY"]?.trim();
  if (!apiKey) {
    throw new Error("external_provider_not_configured");
  }

  if (client && clientKey === apiKey) return client;
  client = new GoogleGenAI({ apiKey });
  clientKey = apiKey;
  return client;
}

/**
 * Keluaran embedding berdimensi terpotong tidak ternormalisasi (norma L2 ~0,70
 * pada 1536). Normalisasi membuat kosinus setara hasil kali titik.
 */
export const normalize = normalizeVector;

export const geminiProvider: AiProvider = {
  async generateStructured({ systemInstruction, prompt, schema, signal }) {
    const startedAt = Date.now();

    const response = await getClient().models.generateContent({
      model: CHAT_MODEL,
      contents: prompt,
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: schema,
        abortSignal: signal ? AbortSignal.any([signal, AbortSignal.timeout(PROVIDER_TIMEOUT_MS)]) : AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
        httpOptions: {timeout: PROVIDER_TIMEOUT_MS, retryOptions: {attempts: 1}},
      },
    });

    return {
      text: response.text ?? "",
      inputTokens: response.usageMetadata?.promptTokenCount ?? 0,
      outputTokens: response.usageMetadata?.candidatesTokenCount ?? 0,
      latencyMs: Date.now() - startedAt,
    };
  },

  async *streamStructured({ systemInstruction, prompt, schema, signal }) {
    const stream = await getClient().models.generateContentStream({
      model: CHAT_MODEL,
      contents: prompt,
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: schema,
        abortSignal: signal ? AbortSignal.any([signal, AbortSignal.timeout(PROVIDER_TIMEOUT_MS)]) : AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
        httpOptions: {timeout: PROVIDER_TIMEOUT_MS, retryOptions: {attempts: 1}},
      },
    });

    for await (const chunk of stream) {
      const text = chunk.text;
      if (text) yield text;
    }
  },

  async embed(texts) {
    const response = await getClient().models.embedContent({
      model: EMBEDDING_MODEL,
      contents: texts,
      config: { outputDimensionality: EMBEDDING_DIMENSIONS, abortSignal: AbortSignal.timeout(10000), httpOptions: {timeout:10000,retryOptions:{attempts:1}} },
    });

    const embeddings = response.embeddings ?? [];
    if (embeddings.length !== texts.length) {
      throw new Error(
        `Jumlah embedding (${embeddings.length}) tidak sama dengan jumlah teks (${texts.length}).`,
      );
    }

    return embeddings.map((item, index) => {
      const values = item.values;
      if (!values || values.length !== EMBEDDING_DIMENSIONS) {
        throw new Error(
          `Embedding ke-${index} berdimensi ${values?.length ?? 0}, seharusnya ${EMBEDDING_DIMENSIONS}.`,
        );
      }
      return normalize(values);
    });
  },
};

// Diganti pada pengujian agar E2E tidak memanggil penyedia sungguhan.
let override: AiProvider | null = null;

export function getProvider(): AiProvider {
  if (isTestRuntime() && override) return override;
  if (providerMode() === "simulation") return fakeProvider;
  if (providerMode() !== "external") throw new Error("external_provider_not_configured");
  return geminiProvider;
}

export function setProvider(provider: AiProvider | null): void {
  if (!isTestRuntime()) throw new Error("Provider overrides are test-only");
  override = provider;
}

export function configuredModel(): string {
  if (isTestRuntime() && override) return "test-provider";
  return providerMode() === "simulation" ? "test-simulation" : CHAT_MODEL;
}

/** Bound the whole operation, including streams; SDK abort alone is not a deadline. */
export async function withProviderDeadline<T>(operation: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Promise.resolve().then(() => operation(controller.signal)),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new Error("external_provider_timeout"));
        }, PROVIDER_TIMEOUT_MS);
      }),
    ]);
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}
