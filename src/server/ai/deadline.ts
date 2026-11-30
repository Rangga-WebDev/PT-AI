/** @format */

import "server-only";

/** Bounds even injected providers that ignore abort; the real SDK receives the signal. */
export async function withAiDeadline<T>(operation: (signal: AbortSignal) => Promise<T>, timeoutMs: number): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation(controller.signal),
      new Promise<never>((_resolve,reject) => {timer=setTimeout(()=>{
        controller.abort();reject(new Error("ai_deadline"));
      },timeoutMs);}),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
    controller.abort();
  }
}