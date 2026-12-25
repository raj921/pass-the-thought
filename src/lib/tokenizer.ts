export const BOS = 1;
export const EOS = 2;
export type Vocab = { pieces: string[]; scores: number[] };

/** Llama 2 byte-pair encoding: start from characters, keep merging the best-scoring neighbours. */
export function createTokenizer({ pieces, scores }: Vocab) {
  const ids = new Map(pieces.map((p, i) => [p, i]));
  return {
    encode(text: string): number[] {
      const out: number[] = [];
      for (const ch of " " + text.trim()) {
        const id = ids.get(ch);
        if (id !== undefined) out.push(id);
        // Bytes 0..255 sit at ids 3..258.
        else for (const byte of new TextEncoder().encode(ch)) out.push(byte + 3);
      }
      for (;;) {
        let best = -1, bestId = -1, bestScore = -Infinity;
        for (let i = 0; i + 1 < out.length; i++) {
          const id = ids.get(pieces[out[i]] + pieces[out[i + 1]]);
          if (id !== undefined && scores[id] > bestScore) [best, bestId, bestScore] = [i, id, scores[id]];
        }
        if (best < 0) return [BOS, ...out];
        out.splice(best, 2, bestId);
      }
    },
    piece(token: number): string {
      const raw = /^<0x([0-9A-F]{2})>$/.exec(pieces[token]);
      return raw ? String.fromCharCode(parseInt(raw[1], 16)) : pieces[token];
    },
  };
}
