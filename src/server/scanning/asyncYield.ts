/**
 * Yield to the event loop between chunks of scan work so the HTTP server can keep
 * answering requests while a large session index refresh is in progress.
 */
export function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}