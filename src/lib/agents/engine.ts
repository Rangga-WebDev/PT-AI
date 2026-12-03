/** @format */

export const MANDIRI_LABEL = "Mandiri — tanpa API AI eksternal";
export const MANDIRI_MODEL = "mandiri-extractive-template-v1";
export const MANDIRI_VERSION = 1;
export const MANDIRI_LIMITATION = "Aturan, pencocokan kata, dan templat tetap; bukan model terlatih atau analisis semantik. Hasil wajib ditinjau.";

export function engineLabel(model: string): string {
  if (model.startsWith("mandiri-")) return MANDIRI_LABEL;
  if (model.startsWith("test-")) return "Simulasi pengujian — bukan AI produksi";
  return model;
}

export type SourceSpan = { text: string; start: number; end: number };

/** Literal, contiguous spans. Offsets refer to the unmodified input, not a normalized copy. */
export function sourceSpans(source: string, maxLength = 600): SourceSpan[] {
  const spans: SourceSpan[] = [];
  for (const match of source.matchAll(/[^\n.!?]+[.!?]?/gu)) {
    const raw = match[0];
    const text = raw.trim();
    if (text.length < 20 || !/[\p{L}]{3}/u.test(text)) continue;
    const start = match.index + raw.indexOf(text);
    let end = start + Math.min(text.length, maxLength);
    if (text.length > maxLength) {
      const boundary = source.lastIndexOf(" ", end);
      if (boundary > start + 20) end = boundary;
    }
    const excerpt = source.slice(start, end).trimEnd();
    spans.push({ text: excerpt, start, end: start + excerpt.length });
  }
  return spans;
}

export function lexicalTerms(text: string): Set<string> {
  return new Set((text.toLocaleLowerCase("id-ID").match(/[\p{L}\p{N}]+/gu) ?? [])
    .filter((word) => word.length > 3 && !["yang", "dari", "dalam", "untuk", "dengan", "pada", "adalah", "atau"].includes(word)));
}

/** Word overlap only; never described as semantic relevance or probability. */
export function lexicalOverlap(text: string, query: string): number {
  const terms = lexicalTerms(text);
  return [...lexicalTerms(query)].filter((word) => terms.has(word)).length;
}

export function containsQuote(source: string, quote: string): boolean {
  const normalize = (text: string) => text.normalize("NFC").replace(/\s+/gu, " ").trim();
  return Boolean(normalize(quote)) && normalize(source).includes(normalize(quote));
}