"use client";

import { useAction, useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useRef, useState } from "react";
import { Ring } from "@/components/ring";
import { Story } from "@/components/story";
import { Button, buttonVariants } from "@/components/ui/button";
import { usePart, type Part } from "@/components/use-part";
import { describe } from "@/lib/describe";
import type { Range } from "@/lib/parts";
import { api } from "../../convex/_generated/api";

const OPENERS = [
  "Once upon a time, a tiny robot found a door in the snow",
  "The moon was missing, so Lily",
  "Nobody believed the dog could talk until",
];
const say = (error: unknown) =>
  error instanceof ConvexError ? String(error.data) : "That didn't go through. Check your connection.";

export function Circle({ code }: { code: string }) {
  const view = useQuery(api.circles.view, { code });
  const part = usePart(code, Boolean(view));
  const baton = useQuery(api.circles.baton, view ? { circleId: view.id } : "skip");

  if (view === undefined) return <Loading />;
  if (view === null)
    return (
      <main className="mx-auto flex max-w-[1152px] flex-col items-start gap-3 px-2 py-4 sm:px-4">
        <h1 className="text-2xl">There&apos;s no circle called {code.slice(0, 5)}</h1>
        <p>Check the code with whoever invited you, or start a circle of your own.</p>
        <Link href="/" className={buttonVariants()}>Go to the start</Link>
      </main>
    );

  const { story, members } = view;
  const mine = members.find((m) => m.id === part.me?.memberId);
  const alone = members.length === 1;
  return (
    <main className="mx-auto grid max-w-[1152px] gap-4 px-2 pb-8 sm:px-4 lg:grid-cols-2 lg:gap-6">
      <h1 className="sr-only">Circle {code}</h1>
      <div className="flex flex-col gap-3 lg:sticky lg:top-2 lg:self-start">
        <Ring
          members={members}
          holder={baton?.holder ?? null}
          me={part.me?.memberId}
          word={story?.status === "telling" ? (story.pieces.at(-1) ?? "") : ""}
        />
        <MyPart part={part} range={mine?.part} />
      </div>
      <div className="flex flex-col gap-4">
        {story && <Story key={story.id} story={story} me={part.me} say={say} />}
        {story?.status !== "telling" && <Begin part={part} again={Boolean(story)} />}
        <Invite code={code} alone={alone} part={part} helpers={view.helpers} />
      </div>
    </main>
  );
}

function Loading() {
  return (
    <main aria-busy className="mx-auto grid max-w-[1152px] gap-4 px-2 pb-8 sm:px-4 lg:grid-cols-2 lg:gap-6">
      <p className="sr-only">Finding the circle</p>
      <div className="aspect-square rounded-lg bg-board" />
      <div className="flex flex-col gap-2">
        <div className="h-6 w-2/3 rounded-md bg-wash" />
        <div className="h-16 rounded-md bg-wash" />
      </div>
    </main>
  );
}

function Begin({ part, again }: { part: Part; again: boolean }) {
  const begin = useMutation(api.stories.begin);
  const [opener, setOpener] = useState(OPENERS[0]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!part.me) return;
        setBusy(true);
        setProblem("");
        await begin({ ...part.me, opener }).catch((error) => setProblem(say(error)));
        setBusy(false);
      }}
    >
      <label htmlFor="opener" className="font-display text-xl font-bold">
        {again ? "Tell another one" : "How does the story start?"}
      </label>
      <input
        id="opener" value={opener} maxLength={80} required autoComplete="off"
        onChange={(e) => setOpener(e.target.value)}
        className="h-7 rounded-md border bg-paper px-2 text-lg"
      />
      <div className="flex flex-wrap gap-1">
        <Button type="submit" disabled={busy || !part.ready}>
          {part.ready ? "Pass the thought" : "Getting your part…"}
        </Button>
        <Button
          type="button" variant="ghost"
          onClick={() => setOpener((o) => OPENERS[(OPENERS.indexOf(o) + 1) % OPENERS.length])}
        >
          Try another start
        </Button>
      </div>
      <p role="alert" className="font-bold text-action empty:hidden">{problem}</p>
    </form>
  );
}

function MyPart({ part, range }: { part: Part; range?: Range | null }) {
  const about = range && describe(range);
  return (
    <section className="flex flex-col gap-1">
      <h2 className="text-xl">{about ? about.title : part.me ? "You're ready to step in" : "Joining the circle"}</h2>
      {about ? (
        <>
          {about.jobs.map((job) => <p key={job}>{job}</p>)}
          <p className="text-quiet">
            {part.ready ? `${about.size} of the model is on this device. Keep this page open.` : `Fetching your ${about.size} of the model.`}
          </p>
        </>
      ) : (
        part.me && <p>All 13 parts are taken. If someone leaves, you take over.</p>
      )}
      {part.thought && <Thought values={part.thought} />}
      <p role="status" className="font-bold text-action empty:hidden">
        {part.problem && "Your part dropped out. Joining again."}
      </p>
    </section>
  );
}

/** The real numbers this device last passed on, one bar each. */
function Thought({ values }: { values: Float32Array }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = canvas.current?.getContext("2d");
    if (!g) return;
    const max = values.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-6);
    g.clearRect(0, 0, 864, 96);
    g.fillStyle = "#ffd23f";
    values.forEach((v, i) => {
      const h = Math.max(2, Math.sqrt(Math.abs(v) / max) * 46);
      g.fillRect(i * 3, v > 0 ? 48 - h : 48, 2, h);
    });
  }, [values]);
  return (
    <figure className="mt-1 flex flex-col gap-1">
      <canvas ref={canvas} width={864} height={96} aria-hidden className="h-8 w-full rounded-md bg-board" />
      <figcaption className="text-quiet">
        The thought you just passed on. It&apos;s 288 numbers, and no single one means anything alone.
      </figcaption>
    </figure>
  );
}

function Invite({ code, alone, part, helpers }: { code: string; alone: boolean; part: Part; helpers: boolean }) {
  const summon = useAction(api.helpers.summon);
  const [coming, setComing] = useState(false);
  const [note, setNote] = useState("");
  const link = typeof location === "undefined" ? "" : `${location.origin}/c/${code}`;
  return (
    <section className="flex flex-col gap-2 border-t pt-3">
      <h2 className="text-xl">{alone ? "Give some of it away" : "Add more people"}</h2>
      <div className="flex flex-wrap items-start gap-3">
        {/* White behind the code in both themes, or phone cameras struggle. */}
        <div className="rounded-md bg-white p-1">
          <QRCodeSVG value={link} size={144} title={`Join circle ${code}`} />
        </div>
        <div className="flex min-w-[208px] flex-1 flex-col items-start gap-2">
          <p>
            {alone
              ? "Scan this with a phone, and half the model moves onto it. The more people, the smaller each part."
              : "Scan to take a part. You can join in the middle of a story."}
          </p>
          <p>Code <strong className="font-display text-2xl tracking-widest">{code}</strong></p>
          <div className="flex flex-wrap gap-1">
            <Button
              variant="outline"
              onClick={() => navigator.clipboard.writeText(link).then(() => setNote("Link copied."), () => setNote(link))}
            >
              Copy the link
            </Button>
            {helpers && part.me && (
              <Button
                variant="outline" disabled={coming}
                onClick={async () => {
                  setComing(true);
                  setNote("A helper is on its way. It takes a few seconds.");
                  await summon(part.me!).then(() => setNote("The helper is joining."), (e) => setNote(say(e)));
                  setComing(false);
                }}
              >
                Add a helper
              </Button>
            )}
          </div>
          <p role="status" className="empty:hidden">{note}</p>
        </div>
      </div>
    </section>
  );
}
