import { readFileSync } from "node:fs";
import rateLimiter from "@convex-dev/rate-limiter/test";
import { convexTest } from "convex-test";
import * as fc from "fast-check";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createStage, createVoice, type Stage } from "../src/lib/model";
import { think } from "../src/lib/node";
import { createTokenizer } from "../src/lib/tokenizer";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";

const modules = import.meta.glob("./**/*.*s");
const bytes = (name: string) => new Uint8Array(readFileSync(`public/model/${name}`)).slice().buffer;
const stageFiles = Array.from({ length: 13 }, (_, i) => bytes(`stage-${i}.bin`));
const voice = {
  ...createVoice(stageFiles[0]),
  ...createTokenizer(JSON.parse(readFileSync("public/model/vocab.json", "utf8"))),
};

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

type Device = { memberId: Id<"members">; secret: string; epoch: number; mind: Map<number, Stage> };

async function openCircle() {
  const t = convexTest(schema, modules);
  rateLimiter.register(t);
  const code = await t.mutation(api.circles.open, {});
  const devices: Device[] = [];
  const join = async () => {
    const secret = crypto.randomUUID();
    const memberId = await t.mutation(api.members.join, { code, name: "Kid", kind: "person", secret });
    devices.push({ memberId, secret, epoch: -1, mind: new Map() });
  };
  const leave = async (i: number) => {
    const [{ memberId, secret }] = devices.splice(i, 1);
    await t.mutation(api.members.leave, { memberId, secret });
  };
  /** Whoever holds the thought works on it with only the stages they own, as a phone would. */
  const step = async () => {
    for (const d of devices) {
      const me = { memberId: d.memberId, secret: d.secret };
      const thought = await t.query(api.stories.mine, me);
      if (!thought) continue;
      if (thought.epoch !== d.epoch) Object.assign(d, { epoch: thought.epoch, mind: new Map() });
      const { data, ...out } = think(thought, thought.part.from === 0 ? voice : null, (s) => {
        if (!d.mind.has(s)) d.mind.set(s, createStage(s, stageFiles[s]));
        return d.mind.get(s)!;
      });
      const sent = { ...me, epoch: thought.epoch, hop: thought.hop, ...out, data: data.buffer };
      await t.mutation(api.stories.pass, sent);
      return sent;
    }
    return null;
  };
  const begin = async (seed: number) => {
    const { memberId, secret } = devices[0];
    await t.mutation(api.stories.begin, { memberId, secret, opener: "The moon was missing, so Lily" });
    await t.run(async (ctx) => {
      const story = (await ctx.db.query("stories").first())!;
      await ctx.db.patch("stories", story._id, { seed });
    });
  };
  const story = async () => (await t.query(api.circles.view, { code }))!.story!;
  const tellWords = async (n: number) => {
    while ((await story()).pieces.length < n && (await step()));
    return (await story()).pieces.slice(0, n).join("");
  };
  return { t, code, devices, join, leave, step, begin, story, tellWords };
}

const WORDS = 14;
async function alone(seed: number) {
  const c = await openCircle();
  await c.join();
  await c.begin(seed);
  return c.tellWords(WORDS);
}

test("one person carrying the whole model tells a readable story", async () => {
  expect(await alone(3)).toBe(" and her mom went to look for it. They searched everywhere, but");
});

test("a story is the same however many people tell it and whoever comes and goes", async () => {
  const seed = 3;
  const expected = await alone(seed);
  const change = fc.record({ steps: fc.integer({ min: 0, max: 9 }), who: fc.option(fc.nat()) });
  await fc.assert(
    fc.asyncProperty(fc.integer({ min: 1, max: 16 }), fc.array(change, { maxLength: 5 }), async (people, changes) => {
      const c = await openCircle();
      for (let i = 0; i < people; i++) await c.join();
      await c.begin(seed);
      for (const { steps, who } of changes) {
        for (let i = 0; i < steps; i++) await c.step();
        if (who === null) await c.join();
        else if (c.devices.length > 1) await c.leave(who % c.devices.length);
      }
      expect(await c.tellWords(WORDS)).toBe(expected);
    }),
    { numRuns: 12 },
  );
});

test("a repeated or out-of-date pass changes nothing", async () => {
  const c = await openCircle();
  await c.join();
  await c.join();
  await c.begin(3);
  const sent = (await c.step())!;
  const before = await c.story();
  expect(await c.t.mutation(api.stories.pass, sent)).toBe("late");
  expect(await c.story()).toEqual(before);
});

test("nobody can pass a thought they aren't holding, or speak without the voice", async () => {
  const c = await openCircle();
  await c.join();
  await c.join();
  await c.begin(3);
  const sent = (await c.step())!;
  const [first, second] = c.devices;
  expect(await c.t.mutation(api.stories.pass, { ...sent, hop: sent.hop + 1 })).toBe("late");
  expect(await c.t.mutation(api.stories.pass, { ...sent, memberId: second.memberId, hop: sent.hop + 1 })).toBe("late");
  await expect(
    c.t.mutation(api.stories.pass, {
      ...sent, memberId: second.memberId, secret: second.secret, hop: sent.hop + 1,
      word: { token: 5, text: "rude", options: [] },
    }),
  ).rejects.toThrow("Only the voice can speak");
  expect(first.secret).not.toBe(second.secret);
});

test("a phone that goes silent is let go and the story carries on", async () => {
  const c = await openCircle();
  await c.join();
  await c.join();
  await c.begin(3);
  await c.step();
  const [quiet] = c.devices.splice(1, 1);
  vi.advanceTimersByTime(8_000);
  const [awake] = c.devices;
  await c.t.mutation(api.members.beat, { memberId: awake.memberId, secret: awake.secret });
  const { id } = await c.story();
  await c.t.mutation(internal.stories.watch, { storyId: id });
  expect(await c.t.mutation(api.members.beat, { memberId: quiet.memberId, secret: quiet.secret })).toBe(false);
  expect((await c.story()).heals).toBe(1);
  expect(await c.tellWords(WORDS)).toBe(await alone(3));
});

test("swapping a word keeps the start and takes the story somewhere else", async () => {
  const c = await openCircle();
  await c.join();
  await c.join();
  await c.begin(3);
  await c.tellWords(8);
  const { id, pieces } = await c.story();
  const options = (await c.t.query(api.stories.wordOptions, { storyId: id, index: 2 }))!;
  const other = options.find((o) => o.text !== pieces[2])!;
  const { memberId, secret } = c.devices[1];
  await c.t.mutation(api.stories.swap, { memberId, secret, storyId: id, index: 2, token: other.token });
  expect((await c.story()).pieces).toEqual([...pieces.slice(0, 2), other.text]);
  await c.tellWords(6);
  expect((await c.story()).pieces.length).toBeGreaterThanOrEqual(6);
  await expect(
    c.t.mutation(api.stories.swap, { memberId, secret, storyId: id, index: 2, token: 31999 }),
  ).rejects.toThrow("never considered");
});
