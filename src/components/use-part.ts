"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect, useState } from "react";
import { animal } from "@/lib/describe";
import type { Me, NodeEvent } from "@/lib/node";

type FromWorker = Exclude<NodeEvent, { type: "error" }> | { type: "error"; message: string };
export type Part = { me: Me | null; ready: boolean; thought: Float32Array | null; problem: string };

/** Make this device one part of the circle for as long as the page is open. */
export function usePart(code: string, enabled: boolean): Part {
  const [part, setPart] = useState<Part>({ me: null, ready: false, thought: null, problem: "" });

  useEffect(() => {
    if (!enabled) return;
    let end: (() => void) | null = null;

    const start = () => {
      const worker = new Worker(new URL("../lib/worker.ts", import.meta.url), { type: "module" });
      let me: Me | null = null;
      worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
        if (data.type === "error") {
          // We can't see into a stranger's phone, so this is how we learn which part failed and why.
          Sentry.captureException(new Error(data.message), { tags: { circle: code } });
          setPart((p) => ({ ...p, ready: false, problem: data.message }));
          return;
        }
        Sentry.addBreadcrumb({ category: "part", message: data.type });
        if (data.type === "joined") {
          me = data.me;
          setPart((p) => ({ ...p, me: data.me, problem: "" }));
        } else if (data.type === "thinking") setPart((p) => ({ ...p, thought: data.thought }));
        else setPart((p) => ({ ...p, ready: data.type === "ready" }));
      };
      worker.onerror = (e) => {
        Sentry.captureException(new Error(e.message || "worker failed to start"), { tags: { circle: code } });
        setPart((p) => ({ ...p, problem: "This browser couldn't start its part." }));
      };
      worker.postMessage({
        convexUrl: process.env.NEXT_PUBLIC_CONVEX_URL,
        siteUrl: location.origin,
        code,
        name: animal(),
        kind: "person",
      });
      end = () => {
        end = null;
        // The page may be about to freeze, and a beacon still gets out when a mutation wouldn't.
        if (me) navigator.sendBeacon(`${process.env.NEXT_PUBLIC_CONVEX_SITE_URL}/leave`, `${me.memberId} ${me.secret}`);
        worker.postMessage("close");
      };
    };

    const leave = () => end?.();
    const look = () => {
      if (document.visibilityState === "visible") {
        if (!end) start();
        navigator.wakeLock?.request("screen").catch(() => {});
      } else if (matchMedia("(pointer: coarse)").matches) {
        // Phones freeze pages you switch away from. Laptops don't, so a background tab keeps its part.
        leave();
      }
    };
    look();
    if (!end) start();
    addEventListener("pagehide", leave);
    addEventListener("pageshow", look);
    document.addEventListener("visibilitychange", look);
    return () => {
      removeEventListener("pagehide", leave);
      removeEventListener("pageshow", look);
      document.removeEventListener("visibilitychange", look);
      leave();
    };
  }, [code, enabled]);

  return part;
}
