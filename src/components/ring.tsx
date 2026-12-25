"use client";

import { useId } from "react";
import { Animal } from "@/components/animals";
import type { Range } from "@/lib/parts";

export type RingMember = { id: string; name: string; kind: "person" | "helper"; part: Range | null };

const spot = (i: number, n: number, r: number) => {
  const angle = (i / n) * 2 * Math.PI - Math.PI / 2;
  // Whole numbers, because the server and the browser can differ in a cosine's last digit.
  return { x: Math.round(200 + r * Math.cos(angle)), y: Math.round(190 + r * Math.sin(angle)) };
};

/** The circle of people, and where the thought is right now. */
export function Ring({
  members, holder, me, word,
}: {
  members: RingMember[];
  holder: string | null;
  me?: string;
  word: string;
}) {
  const holding = members.filter((m) => m.part);
  const waiting = members.length - holding.length;
  const at = holding.findIndex((m) => m.id === holder);
  // Up to six fit with their names underneath. Beyond that, animals shrink and names move outside the ring.
  const crowded = holding.length > 6;
  const radius = crowded ? 108 : 130;
  const scale = crowded ? 0.75 : 1;
  const thought = at >= 0 ? spot(at, holding.length, radius) : null;
  const clip = useId();
  const light = thought && (
    <circle
      r={32 * scale}
      fill="var(--thought)"
      className="transition-transform"
      style={{ transform: `translate(${thought.x}px, ${thought.y}px)` }}
    />
  );
  /** Drawn twice: in chalk on the board, and in ink wherever the light covers it. */
  const drawing = (ink: boolean) => (
    <g color={ink ? "var(--on-thought)" : "var(--chalk)"} fill="currentColor">
      {holding.map((m, i) => {
        const { x, y } = spot(i, holding.length, radius);
        const side = crowded ? Math.sign(x - 200) : 0;
        const label = crowded ? spot(i, holding.length, radius + (side ? 34 : 42)) : { x, y: y + 42 };
        const active = m.id === holder;
        const parts = m.part!.to - m.part!.from + 1;
        return (
          <g key={m.id}>
            <g transform={`translate(${x} ${y}) scale(${scale})`}>
              <Animal name={m.kind === "helper" ? "Helper" : m.name} />
            </g>
            <text
              x={label.x} y={label.y + 5} fontSize="16"
              textAnchor={side > 0 ? "start" : side < 0 ? "end" : "middle"}
              fontWeight={active || m.id === me ? 700 : 400}
              fill={active && !ink ? "var(--thought)" : undefined}
            >
              {m.id === me ? "You" : m.name}
            </text>
            {Array.from({ length: parts }, (_, k) => (
              <circle
                key={k} r="3" cy={label.y + 15} fill={ink ? undefined : "var(--chalk-quiet)"}
                cx={label.x + (side ? side * (4 + k * 10) : (k - (parts - 1) / 2) * 10)}
              />
            ))}
          </g>
        );
      })}
      <text x="200" y="200" textAnchor="middle" fontSize={word.trim().length > 8 ? 22 : 30} fontWeight="700" fontFamily="var(--font-bricolage)">
        {word.trim()}
      </text>
    </g>
  );
  return (
    <div className="rounded-lg bg-board p-1 text-chalk">
      <svg
        viewBox={crowded ? "-10 0 420 380" : "0 0 400 388"}
        role="img"
        aria-label={`${members.length} in the circle${at >= 0 ? `. ${holding[at].name} has the thought` : ""}`}
        className="mx-auto block w-full max-w-[560px] font-sans"
      >
        <circle cx="200" cy="190" r={radius} fill="none" stroke="var(--chalk-quiet)" strokeWidth="2" strokeDasharray="2 8" strokeLinecap="round" />
        {holding.map((m, i) => {
          const { x, y } = spot(i, holding.length, radius);
          return (
            <g key={m.id} fill="var(--board)">
              <circle cx={x} cy={y} r={32 * scale} />
              {!crowded && <rect x={x - 40} y={y + 30} width="80" height="34" />}
            </g>
          );
        })}
        {drawing(false)}
        {light && (
          <>
            <clipPath id={clip}>{light}</clipPath>
            {light}
            <g clipPath={`url(#${clip})`}>{drawing(true)}</g>
          </>
        )}
      </svg>
      <p className="px-2 pb-1 text-center text-chalk-quiet">
        Dots show how many of the 13 parts each one holds.
        {waiting > 0 && ` ${waiting} more ${waiting === 1 ? "is" : "are"} ready to step in.`}
      </p>
    </div>
  );
}
