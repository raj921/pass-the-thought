"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

export default function GlobalError({ error }: { error: Error }) {
  useEffect(() => void Sentry.captureException(error), [error]);
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui", padding: 32 }}>
        <h1>This page stopped working</h1>
        <p>We&apos;ve been told about it. Your circle is still open.</p>
        <button onClick={() => location.reload()}>Come back in</button>
      </body>
    </html>
  );
}
