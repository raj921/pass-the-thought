/**
 * Cut stories15M into one file per stage. Usage:
 *   node scripts/slice-model.ts <stories15M.bin> <tokenizer.bin>
 * Sources (MIT): huggingface.co/karpathy/tinyllamas, github.com/karpathy/llama2.c
 */
import { readFileSync, writeFileSync } from "node:fs";
import { DIM, HIDDEN, LAYERS, STAGES, VOCAB, layout } from "../src/lib/model.ts";

const [modelPath, tokenizerPath] = process.argv.slice(2);
const bin = readFileSync(modelPath);
const header = Array.from({ length: 7 }, (_, i) => bin.readInt32LE(i * 4));
if (header[0] !== DIM || header[1] !== HIDDEN || header[2] !== LAYERS || header[5] !== VOCAB)
  throw new Error(`unexpected model shape ${header}`);

let at = 28;
const take = (n: number) => {
  const out = new Float32Array(bin.buffer.slice(bin.byteOffset + at, bin.byteOffset + at + n * 4));
  at += n * 4;
  return out;
};
const perLayer = (n: number) => Array.from({ length: LAYERS }, () => take(n));

const table = take(VOCAB * DIM);
const attNorm = perLayer(DIM);
const [wq, wk, wv, wo] = [0, 0, 0, 0].map(() => perLayer(DIM * DIM));
const ffnNorm = perLayer(DIM);
const [w1, w2, w3] = [0, 0, 0].map(() => perLayer(DIM * HIDDEN));
const finalNorm = take(DIM);

function write(stage: number, norm: Float32Array, mats: Float32Array[]) {
  const parts: Buffer[] = [Buffer.from(norm.buffer)];
  layout(stage).forEach(([rows, cols], m) => {
    const scale = new Float32Array(rows);
    const q = new Int8Array(rows * cols);
    for (let r = 0; r < rows; r++) {
      const row = mats[m].subarray(r * cols, (r + 1) * cols);
      scale[r] = row.reduce((a, v) => Math.max(a, Math.abs(v)), 0) / 127 || 1;
      for (let c = 0; c < cols; c++) q[r * cols + c] = Math.round(row[c] / scale[r]);
    }
    parts.push(Buffer.from(scale.buffer), Buffer.from(q.buffer));
  });
  writeFileSync(`public/model/stage-${stage}.bin`, Buffer.concat(parts));
}

write(0, finalNorm, [table]);
for (let l = 0; l < LAYERS; l++) {
  write(1 + l * 2, attNorm[l], [wq[l], wk[l], wv[l], wo[l]]);
  write(2 + l * 2, ffnNorm[l], [w1[l], w2[l], w3[l]]);
}

const tok = readFileSync(tokenizerPath);
const pieces: string[] = [], scores: number[] = [];
for (let p = 4; pieces.length < VOCAB; ) {
  scores.push(tok.readFloatLE(p));
  const len = tok.readInt32LE(p + 4);
  pieces.push(tok.toString("utf8", p + 8, p + 8 + len));
  p += 8 + len;
}
writeFileSync("public/model/vocab.json", JSON.stringify({ pieces, scores }));
console.log(`wrote ${STAGES} stages`);
