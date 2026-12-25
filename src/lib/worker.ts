import { runNode, type NodeEvent } from "./node";

// In a worker, thinking never blocks the screen, and heartbeats aren't slowed down when the tab is in the background.
let close: (() => Promise<void>) | undefined;

self.onmessage = async ({ data }: MessageEvent) => {
  if (data === "close") {
    await close?.();
    self.close();
    return;
  }
  close = runNode({
    ...data,
    onEvent: (event: NodeEvent) =>
      self.postMessage(event.type === "error" ? { type: "error", message: event.error.message } : event),
  });
};
