/**
 * A Llama-style transformer cut into stages that different devices can hold.
 *
 * Stage 0 is the voice: it turns a word into a thought and a finished thought
 * back into a word. Stages 1..12 alternate attention and feed-forward for the
 * six layers. A thought is DIM floats per position.
 *
 * Weights: karpathy/tinyllamas stories15M (MIT), quantized by scripts/slice-model.ts.
 */
export const DIM = 288;
export const HIDDEN = 768;
export const LAYERS = 6;
export const HEADS = 6;
export const VOCAB = 32000;
export const MAX_TOKENS = 256;
export const STAGES = 1 + LAYERS * 2;
const HEAD = DIM / HEADS;

/** Tensors in each stage file, in file order: [rows, cols]. A row is a float32 scale plus int8 values. */
export function layout(stage: number): [number, number][] {
  if (stage === 0) return [[VOCAB, DIM]];
  if (stage % 2 === 1) return [[DIM, DIM], [DIM, DIM], [DIM, DIM], [DIM, DIM]];
  return [[HIDDEN, DIM], [DIM, HIDDEN], [HIDDEN, DIM]];
}

/** File format: norm (DIM float32), then per tensor: row scales (float32), then int8 rows. */
export function parseStage(stage: number, buf: ArrayBuffer): { norm: Float32Array; mats: Float32Array[] } {
  const norm = new Float32Array(buf.slice(0, DIM * 4));
  let at = DIM * 4;
  const mats = layout(stage).map(([rows, cols]) => {
    const scale = new Float32Array(buf.slice(at, at + rows * 4));
    at += rows * 4;
    const q = new Int8Array(buf, at, rows * cols);
    at += rows * cols;
    const out = new Float32Array(rows * cols);
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) out[r * cols + c] = q[r * cols + c] * scale[r];
    return out;
  });
  if (at !== buf.byteLength) throw new Error(`stage ${stage}: expected ${at} bytes, got ${buf.byteLength}`);
  return { norm, mats };
}

function rmsNorm(x: Float32Array, w: Float32Array): Float32Array {
  let ss = 0;
  for (let i = 0; i < x.length; i++) ss += x[i] * x[i];
  const k = 1 / Math.sqrt(ss / x.length + 1e-5);
  const out = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) out[i] = x[i] * k * w[i];
  return out;
}

function mul(m: Float32Array, x: Float32Array): Float32Array {
  const cols = x.length;
  const out = new Float32Array(m.length / cols);
  for (let r = 0, at = 0; r < out.length; r++) {
    let sum = 0;
    for (let c = 0; c < cols; c++) sum += m[at++] * x[c];
    out[r] = sum;
  }
  return out;
}

function rotate(v: Float32Array, pos: number) {
  for (let i = 0; i < DIM; i += 2) {
    const angle = pos / Math.pow(10000, (i % HEAD) / HEAD);
    const c = Math.cos(angle), s = Math.sin(angle);
    const a = v[i], b = v[i + 1];
    v[i] = a * c - b * s;
    v[i + 1] = a * s + b * c;
  }
}

export type Thoughts = Float32Array<ArrayBuffer>;

export type Stage = {
  /** Transform thoughts for positions start, start+1, ... in place of the old ones. */
  run(thoughts: Thoughts, start: number): Thoughts;
};

/** One of stages 1..12. Attention stages remember earlier positions, so positions must arrive in order. */
export function createStage(stage: number, buf: ArrayBuffer): Stage {
  const { norm, mats } = parseStage(stage, buf);
  const forward = stage % 2 === 1 ? attention(norm, mats) : feedForward(norm, mats);
  return {
    run(thoughts, start) {
      const out = new Float32Array(thoughts.length);
      for (let i = 0; i * DIM < thoughts.length; i++) {
        const x = thoughts.subarray(i * DIM, (i + 1) * DIM);
        const dx = forward(x, start + i);
        for (let d = 0; d < DIM; d++) out[i * DIM + d] = x[d] + dx[d];
      }
      return out;
    },
  };
}

function attention(norm: Float32Array, [wq, wk, wv, wo]: Float32Array[]) {
  const keys = new Float32Array(MAX_TOKENS * DIM);
  const values = new Float32Array(MAX_TOKENS * DIM);
  let known = 0;
  return (x: Float32Array, pos: number) => {
    if (pos > known || pos >= MAX_TOKENS) throw new Error(`no memory of position ${known}, got ${pos}`);
    known = pos + 1;
    const n = rmsNorm(x, norm);
    const q = mul(wq, n), k = mul(wk, n);
    rotate(q, pos);
    rotate(k, pos);
    keys.set(k, pos * DIM);
    values.set(mul(wv, n), pos * DIM);
    const mixed = new Float32Array(DIM);
    for (let h = 0; h < HEADS; h++) {
      const at = h * HEAD;
      const score = new Float32Array(pos + 1);
      for (let p = 0; p <= pos; p++) {
        let dot = 0;
        for (let i = 0; i < HEAD; i++) dot += q[at + i] * keys[p * DIM + at + i];
        score[p] = dot / Math.sqrt(HEAD);
      }
      softmax(score);
      for (let p = 0; p <= pos; p++)
        for (let i = 0; i < HEAD; i++) mixed[at + i] += score[p] * values[p * DIM + at + i];
    }
    return mul(wo, mixed);
  };
}

function feedForward(norm: Float32Array, [w1, w2, w3]: Float32Array[]) {
  return (x: Float32Array) => {
    const n = rmsNorm(x, norm);
    const a = mul(w1, n), b = mul(w3, n);
    for (let i = 0; i < a.length; i++) a[i] = (a[i] / (1 + Math.exp(-a[i]))) * b[i];
    return mul(w2, a);
  };
}

export function softmax(x: Float32Array) {
  let max = -Infinity, sum = 0;
  for (const v of x) if (v > max) max = v;
  for (let i = 0; i < x.length; i++) sum += x[i] = Math.exp(x[i] - max);
  for (let i = 0; i < x.length; i++) x[i] /= sum;
}

export type Candidate = { token: number; p: number };

export function createVoice(buf: ArrayBuffer) {
  const { norm, mats: [table] } = parseStage(0, buf);
  return {
    embed(tokens: number[]): Thoughts {
      const out = new Float32Array(tokens.length * DIM);
      tokens.forEach((t, i) => out.set(table.subarray(t * DIM, (t + 1) * DIM), i * DIM));
      return out;
    },
    /** Choose the next word from the last thought. `roll` in [0,1) makes the choice repeatable. */
    speak(thoughts: Float32Array, roll: number, temperature = 0.8, topP = 0.9) {
      const logits = mul(table, rmsNorm(thoughts.subarray(thoughts.length - DIM), norm));
      for (let i = 0; i < logits.length; i++) logits[i] /= temperature;
      softmax(logits);
      const ranked: Candidate[] = [];
      // Anything below this cannot be in the top-p set, so it never needs sorting.
      const floor = (1 - topP) / (VOCAB - 1);
      for (let t = 0; t < logits.length; t++) if (logits[t] >= floor) ranked.push({ token: t, p: logits[t] });
      ranked.sort((a, b) => b.p - a.p || a.token - b.token);
      let mass = 0, n = 0;
      while (n < ranked.length && mass < topP) mass += ranked[n++].p;
      let at = roll * mass, pick = 0;
      while (pick < n - 1 && (at -= ranked[pick].p) >= 0) pick++;
      return { token: ranked[pick].token, candidates: ranked.slice(0, 5) };
    },
  };
}

/** Same seed and position always give the same roll, so a healed story continues as it would have. */
export function rollFor(seed: number, pos: number): number {
  let t = (seed + Math.imul(pos + 1, 0x6d2b79f5)) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
