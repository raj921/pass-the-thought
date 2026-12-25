"use client";

import { useMutation, useQuery } from "convex/react";
import { useEffect, useState } from "react";
import type { Me } from "@/lib/node";
import type { Id } from "../../convex/_generated/dataModel";
import { api } from "../../convex/_generated/api";

type StoryView = {
  id: Id<"stories">;
  opener: string;
  pieces: string[];
  status: "telling" | "done";
  passes: number;
  heals: number;
};

export function Story({ story, me, say }: { story: StoryView; me: Me | null; say: (e: unknown) => string }) {
  const [chosen, setChosen] = useState<number | null>(null);
  const [seenHeals, setSeenHeals] = useState(story.heals);
  const healing = story.heals > seenHeals;
  useEffect(() => {
    if (!healing) return;
    const timer = setTimeout(() => setSeenHeals(story.heals), 4000);
    return () => clearTimeout(timer);
  }, [healing, story.heals]);

  const picked = chosen !== null && chosen < story.pieces.length ? chosen : null;
  return (
    <section className="flex flex-col gap-2">
      <h2 className="sr-only">The story</h2>
      <p className="min-h-24 border border-l-8 bg-page px-3 py-2 text-xl whitespace-pre-line">
        <span className="text-quiet">{story.opener}</span>
        <span role="group" aria-label="Words the circle chose. Use the arrow keys to move between them.">
          {story.pieces.map((piece, i) => (
            // A span, because a real button can't wrap mid-line and would keep the space at the start of one.
            <span
              key={i}
              role="button"
              // One stop for the Tab key, arrows inside: a story has dozens of words.
              tabIndex={i === (picked ?? 0) ? 0 : -1}
              aria-pressed={i === picked}
              onClick={() => setChosen(i === picked ? null : i)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setChosen(i === picked ? null : i);
                }
                const next = e.key === "ArrowRight" ? "nextElementSibling" : e.key === "ArrowLeft" ? "previousElementSibling" : null;
                if (next) (e.currentTarget[next] as HTMLElement | null)?.focus();
              }}
              className="cursor-pointer rounded-md hover:bg-wash aria-pressed:bg-ink aria-pressed:text-paper"
            >
              {story.status === "telling" && i === story.pieces.length - 1 && i !== picked ? (
                <>
                  {piece.match(/^\s*/)![0]}
                  <span className="rounded-md bg-thought text-on-thought">{piece.trimStart()}</span>
                </>
              ) : piece}
            </span>
          ))}
        </span>
      </p>
      {picked !== null && (
        <Options key={picked} story={story} index={picked} me={me} say={say} close={() => setChosen(null)} />
      )}
      <p role="status" className="text-quiet">
        {healing
          ? "The circle changed. Rebuilding the thought from the words so far."
          : story.status === "telling"
            ? "Tap a word to see what the AI nearly said."
            : `${story.pieces.join("").trim().split(/\s+/).length} new words in ${story.passes} passes. Tap a word to change what happened.`}
      </p>
    </section>
  );
}

function Options({
  story, index, me, say, close,
}: {
  story: StoryView;
  index: number;
  me: Me | null;
  say: (e: unknown) => string;
  close: () => void;
}) {
  const options = useQuery(api.stories.wordOptions, { storyId: story.id, index });
  const swap = useMutation(api.stories.swap);
  const [problem, setProblem] = useState("");
  const said = story.pieces[index];
  if (!options) return <div aria-busy className="h-24 rounded-lg bg-wash" />;
  return (
    <div className="flex flex-col gap-1 rounded-lg bg-wash p-2">
      <h3 className="text-lg">What the AI could have said here</h3>
      <ul className="flex flex-col gap-1">
        {options.map((o) => (
          <li key={o.token}>
            <button
              type="button"
              disabled={!me || o.text === said}
              onClick={() =>
                swap({ ...me!, storyId: story.id, index, token: o.token }).then(close, (e) => setProblem(say(e)))
              }
              className="relative flex h-6 w-full items-center justify-between overflow-hidden rounded-md border bg-paper px-2 text-left transition enabled:hover:border-ink"
            >
              <span
                aria-hidden
                className="absolute inset-y-0 left-0 border-r-2 border-ink bg-wash"
                style={{ width: `${o.p * 100}%` }}
              />
              <span className="relative font-bold">
                {o.text.trim() || (o.text.includes("\n") ? "new line" : o.text.includes("s>") ? "the end" : "space")}
                {o.text === said && <span className="font-normal"> (said)</span>}
              </span>
              <span className="relative tabular-nums">{o.p < 0.01 ? "under 1" : Math.round(o.p * 100)}%</span>
            </button>
          </li>
        ))}
      </ul>
      <p>Choose a different one, and the story carries on from there.</p>
      <p role="alert" className="font-bold text-action empty:hidden">{problem}</p>
    </div>
  );
}
