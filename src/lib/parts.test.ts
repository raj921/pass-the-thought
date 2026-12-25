import * as fc from "fast-check";
import { expect, test } from "vitest";
import { STAGES } from "./model";
import { holds, shareOut, SPEAK } from "./parts";

test("every stage has exactly one holder, whatever the size of the circle", () => {
  fc.assert(
    fc.property(fc.integer({ min: 1, max: 40 }), (people) => {
      const parts = shareOut(people);
      expect(parts).toHaveLength(people);
      for (let stage = 0; stage < STAGES; stage++)
        expect(parts.filter((p) => p && holds(p, stage))).toHaveLength(1);
      expect(parts.findIndex((p) => p && holds(p, SPEAK))).toBe(0);
    }),
  );
});
