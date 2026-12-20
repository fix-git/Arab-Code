// A write may have succeeded even when the response is lost. Never resend it.
export class StoreResponseError extends Error {
  status: number;
  constructor(status: number) {
    super("Database unavailable");
    this.status = status;
  }
}

export async function sendCommand<T>(
  retryable: boolean,
  send: (signal: AbortSignal, attempt: number) => Promise<T>,
): Promise<T> {
  if (!retryable) return send(AbortSignal.timeout(8000), 1);
  const deadline = AbortSignal.timeout(7500);
  try {
    return await send(AbortSignal.any([deadline, AbortSignal.timeout(3500)]), 1);
  } catch (err) {
    const transient = err instanceof StoreResponseError
      ? [408, 500, 502, 503, 504].includes(err.status)
      : err instanceof TypeError || (err instanceof Error && err.name === "TimeoutError");
    if (!transient || deadline.aborted) throw err;
    await new Promise(resolve => setTimeout(resolve, 120 + Math.floor(Math.random() * 80)));
    deadline.throwIfAborted();
    return send(deadline, 2);
  }
}
