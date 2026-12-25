"use client";

import { OTPField } from "@base-ui/react/otp-field";
import { useMutation } from "convex/react";
import { ConvexError } from "convex/values";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Ring, type RingMember } from "@/components/ring";
import { Button } from "@/components/ui/button";
import { shareOut } from "@/lib/parts";
import { api } from "../../convex/_generated/api";

const SAMPLE = ["Otter", "Heron", "Fox", "Panda", "Moose"];
const members: RingMember[] = shareOut(SAMPLE.length).map((part, i) => ({
  id: SAMPLE[i], name: SAMPLE[i], kind: "person", part,
}));
const LINE = "Once upon a time, a tiny robot found a door in the snow.".split(" ");

export function SampleRing() {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => setTick((t) => t + 1), 450);
    return () => clearInterval(timer);
  }, []);
  const word = LINE[Math.floor(tick / SAMPLE.length) % LINE.length];
  return <Ring members={members} holder={SAMPLE[tick % SAMPLE.length]} word={word} />;
}

export function Enter() {
  const router = useRouter();
  const open = useMutation(api.circles.open);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  return (
    <div className="flex flex-col gap-3">
      <Button
        disabled={busy}
        className="self-start"
        onClick={async () => {
          setBusy(true);
          setProblem("");
          try {
            router.push(`/c/${await open({})}`);
          } catch (error) {
            setProblem(error instanceof ConvexError ? String(error.data) : "Couldn't open a circle. Check your connection.");
            setBusy(false);
          }
        }}
      >
        {busy ? "Opening…" : "Start a circle"}
      </Button>
      <form
        className="flex flex-wrap items-end gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          const code = String(new FormData(e.currentTarget).get("code"));
          if (code) router.push(`/c/${encodeURIComponent(code)}`);
        }}
      >
        <div className="flex flex-col gap-0.5">
          <label htmlFor="code">Got a code?</label>
          <OTPField.Root
            id="code" name="code" length={5} required autoComplete="off" validationType="alphanumeric"
            normalizeValue={(v) => v.toUpperCase()} className="flex gap-1"
          >
            {[1, 2, 3, 4, 5].map((n) => (
              <OTPField.Input
                key={n} aria-label={n > 1 ? `Letter ${n} of 5` : undefined} autoCapitalize="characters" spellCheck={false}
                className="h-6 w-5 rounded-md border bg-paper text-center text-lg font-bold uppercase"
              />
            ))}
          </OTPField.Root>
        </div>
        <Button type="submit" variant="outline">Join</Button>
      </form>
      <p role="alert" className="font-bold text-action empty:hidden">{problem}</p>
    </div>
  );
}
