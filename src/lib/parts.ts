import { STAGES } from "./model";

/** The stage after the last one: back to the voice, to be spoken as a word. */
export const SPEAK = STAGES;
export type Range = { from: number; to: number };

/**
 * Split the stages between people, in the order they joined, as evenly as possible.
 * Everyone past the number of stages is an understudy (null) until somebody leaves.
 */
export function shareOut(people: number): (Range | null)[] {
  const holders = Math.min(people, STAGES);
  return Array.from({ length: people }, (_, i) =>
    i < holders
      ? { from: Math.floor((i * STAGES) / holders), to: Math.floor(((i + 1) * STAGES) / holders) - 1 }
      : null,
  );
}

/** Which stage index a holder must own to work on `stage`. */
export const ownerStage = (stage: number) => (stage === SPEAK ? 0 : stage);
export const holds = (r: Range, stage: number) => ownerStage(stage) >= r.from && ownerStage(stage) <= r.to;
