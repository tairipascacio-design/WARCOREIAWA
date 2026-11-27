export const PAD_ID = 0;
export const BOS_ID = 1;
export const EOS_ID = 2;
export const UNK_ID = 3;
const BASE_BYTE_OFFSET = 4;
const BASE_VOCAB_SIZE = 260;

export interface SerializedTokenizer {
  type: string;
  vocab_size: number;
  merges: Array<[number, number]>;
}

export class LocalBpeTokenizer {
  readonly vocabSize: number;
  readonly merges: Array<[number, number]>;
  private readonly idToBytes: Map<number, number[]>;
  private readonly mergeLookup: Map<string, number>;
  private readonly encoder = new TextEncoder();
  private readonly decoder = new TextDecoder('utf-8', { fatal: false });

  private constructor(
    vocabSize: number,
    merges: Array<[number, number]>,
    idToBytes: Map<number, number[]>
  ) {
    this.vocabSize = vocabSize;
    this.merges = merges;
    this.idToBytes = idToBytes;
    this.mergeLookup = new Map<string, number>();
    merges.forEach(([l, r], idx) => {
      this.mergeLookup.set(`${l}:${r}`, BASE_VOCAB_SIZE + idx);
    });
  }

  static trainFromCorpus(
    corpusText: string,
    targetVocabSize: number
  ): LocalBpeTokenizer {
    const cappedVocab = Math.max(
      BASE_VOCAB_SIZE,
      Math.min(8192, Math.floor(targetVocabSize))
    );
    const rawBytes = new TextEncoder().encode(corpusText);
    let ids = new Int32Array(rawBytes.length);
    for (let i = 0; i < rawBytes.length; i++) {
      ids[i] = BASE_BYTE_OFFSET + (rawBytes[i] & 0xff);
    }

    const idToBytes = new Map<number, number[]>();
    idToBytes.set(PAD_ID, []);
    idToBytes.set(BOS_ID, []);
    idToBytes.set(EOS_ID, []);
    idToBytes.set(UNK_ID, []);
    for (let b = 0; b < 256; b++) {
      idToBytes.set(BASE_BYTE_OFFSET + b, [b]);
    }

    const merges: Array<[number, number]> = [];
    let nextId = BASE_VOCAB_SIZE;

    while (nextId < cappedVocab && ids.length >= 2) {
      const counts = new Map<string, number>();
      let bestKey = '';
      let bestCount = 0;
      for (let i = 0; i < ids.length - 1; i++) {
        const key = `${ids[i]}:${ids[i + 1]}`;
        const c = (counts.get(key) ?? 0) + 1;
        counts.set(key, c);
        if (c > bestCount) {
          bestCount = c;
          bestKey = key;
        }
      }
      if (bestCount < 2 || !bestKey) break;

      const [leftStr, rightStr] = bestKey.split(':');
      const left = Number(leftStr);
      const right = Number(rightStr);
      merges.push([left, right]);

      const leftBytes = idToBytes.get(left) ?? [];
      const rightBytes = idToBytes.get(right) ?? [];
      idToBytes.set(nextId, [...leftBytes, ...rightBytes]);

      const merged = new Int32Array(ids.length);
      let writeIdx = 0;
      let readIdx = 0;
      while (readIdx < ids.length) {
        if (
          readIdx + 1 < ids.length &&
          ids[readIdx] === left &&
          ids[readIdx + 1] === right
        ) {
          merged[writeIdx++] = nextId;
          readIdx += 2;
        } else {
          merged[writeIdx++] = ids[readIdx++];
        }
      }
      ids = merged.slice(0, writeIdx);
      nextId++;
    }

    return new LocalBpeTokenizer(nextId, merges, idToBytes);
  }

  static fromJSON(data: SerializedTokenizer): LocalBpeTokenizer {
    const idToBytes = new Map<number, number[]>();
    idToBytes.set(PAD_ID, []);
    idToBytes.set(BOS_ID, []);
    idToBytes.set(EOS_ID, []);
    idToBytes.set(UNK_ID, []);
    for (let b = 0; b < 256; b++) {
      idToBytes.set(BASE_BYTE_OFFSET + b, [b]);
    }
    let nextId = BASE_VOCAB_SIZE;
    const merges: Array<[number, number]> = [];
    for (const [left, right] of data.merges) {
      merges.push([left, right]);
      const leftBytes = idToBytes.get(left) ?? [];
      const rightBytes = idToBytes.get(right) ?? [];
      idToBytes.set(nextId++, [...leftBytes, ...rightBytes]);
    }
    return new LocalBpeTokenizer(
      Math.max(data.vocab_size, nextId),
      merges,
      idToBytes
    );
  }

  encode(
    text: string,
    addBos = false,
    addEos = false
  ): Int32Array {
    const bytes = this.encoder.encode(text);
    const tokens = new Int32Array(bytes.length);
    for (let i = 0; i < bytes.length; i++) {
      tokens[i] = BASE_BYTE_OFFSET + (bytes[i] & 0xff);
    }
    let len = tokens.length;

    while (len >= 2) {
      let bestRank = Number.MAX_SAFE_INTEGER;
      let bestLeft = -1;
      let bestRight = -1;
      let bestMergedId = -1;

      for (let i = 0; i < len - 1; i++) {
        const mergedId = this.mergeLookup.get(`${tokens[i]}:${tokens[i + 1]}`);
        if (mergedId !== undefined && mergedId < bestRank) {
          bestRank = mergedId;
          bestLeft = tokens[i];
          bestRight = tokens[i + 1];
          bestMergedId = mergedId;
        }
      }
      if (bestMergedId === -1) break;

      let writeIdx = 0;
      let readIdx = 0;
      while (readIdx < len) {
        if (
          readIdx + 1 < len &&
          tokens[readIdx] === bestLeft &&
          tokens[readIdx + 1] === bestRight
        ) {
          tokens[writeIdx++] = bestMergedId;
          readIdx += 2;
        } else {
          tokens[writeIdx++] = tokens[readIdx++];
        }
      }
      len = writeIdx;
    }

    const extra = (addBos ? 1 : 0) + (addEos ? 1 : 0);
    const result = new Int32Array(len + extra);
    let pos = 0;
    if (addBos) result[pos++] = BOS_ID;
    result.set(tokens.subarray(0, len), pos);
    pos += len;
    if (addEos) result[pos] = EOS_ID;
    return result;
  }

  decode(ids: ArrayLike<number>): string {
    const out: number[] = [];
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i];
      if (id <= UNK_ID) continue;
      const chunk = this.idToBytes.get(id);
      if (!chunk) continue;
      for (let j = 0; j < chunk.length; j++) {
        out.push(chunk[j]);
      }
    }
    return this.decoder.decode(new Uint8Array(out));
  }

  decodeToken(id: number): string {
    if (id === PAD_ID) return '<PAD>';
    if (id === BOS_ID) return '<BOS>';
    if (id === EOS_ID) return '<EOS>';
    if (id === UNK_ID) return '<UNK>';
    const chunk = this.idToBytes.get(id);
    if (!chunk) return '';
    return this.decoder.decode(new Uint8Array(chunk));
  }

  toJSON(): SerializedTokenizer {
    return {
      type: 'warcore_byte_bpe',
      vocab_size: this.vocabSize,
      merges: this.merges,
    };
  }
}
