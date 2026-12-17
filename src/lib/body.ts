/**
 * Reads the body of a request without trusting its size. A Route Handler on a self-hosted Node server has no platform
 * limit, and a body is read in full before anything can be said about it, so every public route that reads one caps it.
 */

/** Whether `content-length` already says the body is over `maxBytes`: the body need not be read at all. */
export function declaredTooLarge(request: Request, maxBytes: number): boolean {
  return Number(request.headers.get("content-length")) > maxBytes;
}

/**
 * Reads a body into one array, or returns null as soon as it is over `maxBytes`: the stream is cancelled (an error of
 * the cancel is ignored) and the rest is never read. No body is an empty array.
 */
export async function readCapped(body: ReadableStream<Uint8Array> | null, maxBytes: number): Promise<Uint8Array | null> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > maxBytes) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.length;
  }
  return bytes;
}

/** A JSON body read within `maxBytes`: the value, or why there is none (over the cap, or not JSON, or a body that cannot be read). */
export async function readJsonCapped(
  request: Request,
  maxBytes: number,
): Promise<{ kind: "ok"; json: unknown } | { kind: "too_large" } | { kind: "invalid" }> {
  if (declaredTooLarge(request, maxBytes)) return { kind: "too_large" };
  const bytes = await readCapped(request.body, maxBytes).catch(() => new Uint8Array());
  if (bytes === null) return { kind: "too_large" };
  try {
    return { kind: "ok", json: JSON.parse(new TextDecoder().decode(bytes)) };
  } catch {
    return { kind: "invalid" };
  }
}
