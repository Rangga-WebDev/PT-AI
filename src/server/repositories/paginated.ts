/** @format */
import "server-only";
import { unwrap } from "./shared";

/** PostgREST memiliki batas baris; pembacaan rekap tidak boleh terpotong diam-diam. */
export async function readAllRows<T>(
  query: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string; code?: string } | null }>,
  context: string,
): Promise<T[]> {
  const rows: T[] = [];
  const size = 500;
  for (let from = 0; ; from += size) {
    const batch = unwrap(await query(from, from + size - 1), context);
    rows.push(...batch);
    if (batch.length < size) return rows;
  }
}