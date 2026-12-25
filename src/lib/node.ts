import { ConvexClient } from "convex/browser";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { createStage, createVoice, rollFor, DIM, STAGES, type Stage, type Thoughts } from "./model";
import { holds, SPEAK, type Range } from "./parts";
import { createTokenizer } from "./tokenizer";

export type Me = { memberId: Id<"members">; secret: string };
export type NodeEvent =
  | { type: "joined"; me: Me }
  | { type: "loading"; part: Range | null }
  | { type: "ready" }
  | { type: "thinking"; stage: number; thought: Float32Array }
  | { type: "error"; error: Error };

type Voice = ReturnType<typeof createVoice> & ReturnType<typeof createTokenizer>;
export type Incoming = {
  part: Range;
  stage: number;
  start: number;
  data?: ArrayBuffer;
  voice: { opener: string; tokens: number[]; seed: number } | null;
};

/** Do every stage this device holds, then say what to pass on. Speaks at most one word. */
export function think(t: Incoming, voice: Voice | null, stageAt: (stage: number) => Stage) {
  let { stage, start } = t;
  let x: Thoughts | null = t.data ? new Float32Array(t.data) : null;
  let word;
  if (stage === 0) {
    if (!voice || !t.voice) throw new Error("not the voice");
    x = voice.embed([...voice.encode(t.voice.opener), ...t.voice.tokens]);
    stage = 1;
  } else if (stage === SPEAK) {
    if (!voice || !t.voice || !x) throw new Error("not the voice");
    const next = start + x.length / DIM;
    const { token, candidates } = voice.speak(x, rollFor(t.voice.seed, next));
    const options = candidates.map((c) => ({ ...c, text: voice.piece(c.token) }));
    word = { token, text: voice.piece(token), options };
    x = voice.embed([token]);
    start = next;
    stage = 1;
  }
  if (!x) throw new Error("empty thought");
  let data = x;
  while (stage < SPEAK && holds(t.part, stage)) data = stageAt(stage++).run(data, start);
  return { stage, start, word, data };
}

/**
 * Be one part of the circle: join, keep the right files loaded, and think when
 * the thought arrives. Runs in a Web Worker on phones and in Node on a helper.
 */
export function runNode(options: {
  convexUrl: string;
  siteUrl: string;
  code: string;
  name: string;
  kind: "person" | "helper";
  onEvent: (event: NodeEvent) => void;
}) {
  const { code, name, kind, onEvent } = options;
  const client = new ConvexClient(options.convexUrl);
  const files = new Map<string, Promise<ArrayBuffer>>();
  let voice: Promise<Voice> | null = null;
  let stages = new Map<number, Stage>();
  let epoch = -1;
  let last = "";
  let stop = () => {};
  let current: Me | null = null;
  let closed = false;

  const file = (path: string) => {
    let hit = files.get(path);
    if (!hit) {
      hit = fetch(`${options.siteUrl}/model/${path}`).then((r) => {
        if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
        return r.arrayBuffer();
      });
      hit.catch(() => files.delete(path));
      files.set(path, hit);
    }
    return hit;
  };
  const getVoice = () =>
    (voice ??= Promise.all([file("stage-0.bin"), file("vocab.json")])
      .then(([bin, vocab]) => ({
        ...createVoice(bin),
        ...createTokenizer(JSON.parse(new TextDecoder().decode(vocab))),
      }))
      .catch((error) => {
        voice = null;
        throw error;
      }));
  const load = (part: Range) =>
    Promise.all(
      Array.from({ length: part.to - part.from + 1 }, (_, i) => part.from + i).map((s) =>
        s === 0 ? getVoice() : file(`stage-${s}.bin`),
      ),
    );

  async function join() {
    stop();
    const me: Me = { memberId: "" as Id<"members">, secret: crypto.randomUUID() };
    me.memberId = await client.mutation(api.members.join, { code, name, kind, secret: me.secret });
    if (closed) return void (await client.mutation(api.members.leave, me));
    current = me;
    onEvent({ type: "joined", me });

    let alive = true;
    const rejoin = (error?: Error) => {
      if (!alive) return;
      if (error) onEvent({ type: "error", error });
      stop();
      // Leaving first makes the circle heal now instead of waiting for our heartbeat to lapse.
      const gone = client.mutation(api.members.leave, me).catch(() => {});
      gone.then(() => setTimeout(() => void (closed || join().catch(fail)), 500 + Math.random() * 1500));
    };

    const offPart = client.onUpdate(api.members.mine, me, async (mine) => {
      if (!mine || !alive) return;
      onEvent({ type: "loading", part: mine.part });
      try {
        if (mine.part) await load(mine.part);
        if (!alive) return;
        onEvent({ type: "ready" });
        // Have everything small on hand, so taking over a part later is instant.
        // The voice is 9 MB, so only the next in line keeps a spare.
        await load({ from: mine.rank <= 1 ? 0 : 1, to: STAGES - 1 });
      } catch (error) {
        rejoin(error as Error);
      }
    });

    const offThought = client.onUpdate(api.stories.mine, me, async (t) => {
      if (!t || !alive || last === `${me.memberId}:${t.epoch}:${t.hop}`) return;
      last = `${me.memberId}:${t.epoch}:${t.hop}`;
      try {
        if (t.epoch !== epoch) {
          stages = new Map();
          epoch = t.epoch;
        }
        const mind = stages;
        const [myVoice] = await Promise.all([t.part.from === 0 ? getVoice() : null, load(t.part)]);
        for (let s = Math.max(1, t.part.from); s <= t.part.to; s++)
          if (!mind.has(s)) mind.set(s, createStage(s, await file(`stage-${s}.bin`)));
        if (!alive || mind !== stages) return;
        const { data, ...out } = think(t, myVoice, (s) => mind.get(s)!);
        onEvent({ type: "thinking", stage: out.stage, thought: data.slice(-DIM) });
        await client.mutation(api.stories.pass, {
          ...me, epoch: t.epoch, hop: t.hop, ...out, data: data.buffer,
        });
      } catch (error) {
        rejoin(error as Error);
      }
    });

    const timer = setInterval(async () => {
      const kept = await client.mutation(api.members.beat, me).catch(() => true);
      if (!kept) rejoin();
    }, 2500);

    stop = () => {
      alive = false;
      clearInterval(timer);
      offPart();
      offThought();
    };
  }

  const fail = (error: Error) => onEvent({ type: "error", error });
  void join().catch(fail);
  return async () => {
    closed = true;
    stop();
    if (current) await client.mutation(api.members.leave, current).catch(() => {});
    await client.close();
  };
}
