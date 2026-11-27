import { BOS_ID, EOS_ID, PAD_ID, UNK_ID } from './bpeTokenizer';

class SeededRng {
  private state: number;
  constructor(seed: number) {
    this.state = (seed >>> 0) || 42;
  }
  next(): number {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
}

function initNormal(arr: Float32Array, rng: SeededRng, std: number) {
  let i = 0;
  while (i < arr.length) {
    const u1 = Math.max(1e-7, Math.min(1, rng.next()));
    const u2 = rng.next();
    const mag = std * Math.sqrt(-2.0 * Math.log(u1));
    arr[i++] = mag * Math.cos(2.0 * Math.PI * u2);
    if (i < arr.length) {
      arr[i++] = mag * Math.sin(2.0 * Math.PI * u2);
    }
  }
}

function gelu(x: number): number {
  const k = 0.7978845608;
  const inner = k * (x + 0.044715 * x * x * x);
  return 0.5 * x * (1.0 + Math.tanh(inner));
}

function geluGrad(x: number): number {
  const k = 0.7978845608;
  const x2 = x * x;
  const inner = k * (x + 0.044715 * x * x2);
  const t = Math.tanh(inner);
  const sech2 = 1.0 - t * t;
  const dInner = k * (1.0 + 3.0 * 0.044715 * x2);
  return 0.5 * (1.0 + t) + 0.5 * x * sech2 * dInner;
}

function sumSq(arr: Float32Array): number {
  let acc = 0;
  for (let i = 0; i < arr.length; i++) {
    acc += arr[i] * arr[i];
  }
  return acc;
}

function adamUpdate(
  w: Float32Array,
  g: Float32Array,
  m: Float32Array,
  v: Float32Array,
  lr: number,
  clipScale: number,
  wd: number,
  b1: number,
  b2: number,
  eps: number,
  bc1: number,
  bc2: number
) {
  for (let i = 0; i < w.length; i++) {
    const grad = g[i] * clipScale;
    const mi = b1 * m[i] + (1.0 - b1) * grad;
    const vi = b2 * v[i] + (1.0 - b2) * grad * grad;
    m[i] = mi;
    v[i] = vi;
    const mHat = mi / bc1;
    const vHat = vi / bc2;
    const decay = wd > 0 ? wd * w[i] : 0;
    w[i] -= lr * (mHat / (Math.sqrt(vHat) + eps) + decay);
  }
}

function layerNormForward(
  x: Float32Array,
  gamma: Float32Array,
  beta: Float32Array,
  tLen: number,
  dModel: number,
  out: Float32Array,
  xHatOut: Float32Array,
  invStdOut: Float32Array
) {
  const invD = 1.0 / dModel;
  for (let t = 0; t < tLen; t++) {
    const off = t * dModel;
    let mean = 0;
    for (let d = 0; d < dModel; d++) mean += x[off + d];
    mean *= invD;

    let variance = 0;
    for (let d = 0; d < dModel; d++) {
      const diff = x[off + d] - mean;
      variance += diff * diff;
    }
    variance *= invD;
    const invStd = 1.0 / Math.sqrt(variance + 1e-5);
    invStdOut[t] = invStd;

    for (let d = 0; d < dModel; d++) {
      const xHat = (x[off + d] - mean) * invStd;
      xHatOut[off + d] = xHat;
      out[off + d] = gamma[d] * xHat + beta[d];
    }
  }
}

function layerNormBackward(
  dOut: Float32Array,
  xHat: Float32Array,
  invStd: Float32Array,
  gamma: Float32Array,
  tLen: number,
  dModel: number,
  dInOut: Float32Array,
  dGammaAccum: Float32Array,
  dBetaAccum: Float32Array,
  accumulateIn = false
) {
  const invD = 1.0 / dModel;
  for (let t = 0; t < tLen; t++) {
    const off = t * dModel;
    const istd = invStd[t];
    let meanDxHat = 0;
    let meanDxHatXHat = 0;
    for (let d = 0; d < dModel; d++) {
      const doutVal = dOut[off + d];
      const xh = xHat[off + d];
      dGammaAccum[d] += doutVal * xh;
      dBetaAccum[d] += doutVal;
      const dxHat = doutVal * gamma[d];
      meanDxHat += dxHat;
      meanDxHatXHat += dxHat * xh;
    }
    meanDxHat *= invD;
    meanDxHatXHat *= invD;
    for (let d = 0; d < dModel; d++) {
      const dxHat = dOut[off + d] * gamma[d];
      const dInVal = istd * (dxHat - meanDxHat - xHat[off + d] * meanDxHatXHat);
      if (accumulateIn) dInOut[off + d] += dInVal;
      else dInOut[off + d] = dInVal;
    }
  }
}

function matmul(
  a: Float32Array,
  b: Float32Array,
  c: Float32Array,
  m: number,
  k: number,
  n: number
) {
  for (let i = 0; i < m; i++) {
    const aRow = i * k;
    const cRow = i * n;
    for (let j = 0; j < n; j++) c[cRow + j] = 0;
    for (let p = 0; p < k; p++) {
      const aVal = a[aRow + p];
      const bRow = p * n;
      for (let j = 0; j < n; j++) {
        c[cRow + j] += aVal * b[bRow + j];
      }
    }
  }
}

function matmulPlusBias(
  a: Float32Array,
  b: Float32Array,
  bias: Float32Array,
  c: Float32Array,
  m: number,
  k: number,
  n: number
) {
  for (let i = 0; i < m; i++) {
    const aRow = i * k;
    const cRow = i * n;
    c.set(bias, cRow);
    for (let p = 0; p < k; p++) {
      const aVal = a[aRow + p];
      const bRow = p * n;
      for (let j = 0; j < n; j++) {
        c[cRow + j] += aVal * b[bRow + j];
      }
    }
  }
}

function matmulTransposeA(
  a: Float32Array,
  b: Float32Array,
  c: Float32Array,
  m: number,
  k: number,
  n: number,
  accumulate: boolean
) {
  if (!accumulate) c.fill(0);
  for (let i = 0; i < m; i++) {
    const aRow = i * k;
    const bRow = i * n;
    for (let p = 0; p < k; p++) {
      const aVal = a[aRow + p];
      const cRow = p * n;
      for (let j = 0; j < n; j++) {
        c[cRow + j] += aVal * b[bRow + j];
      }
    }
  }
}

function matmulTransposeB(
  a: Float32Array,
  b: Float32Array,
  c: Float32Array,
  m: number,
  n: number,
  k: number,
  accumulate = false
) {
  for (let i = 0; i < m; i++) {
    const aRow = i * n;
    const cRow = i * k;
    for (let p = 0; p < k; p++) {
      const bRow = p * n;
      let sum = 0;
      for (let j = 0; j < n; j++) {
        sum += a[aRow + j] * b[bRow + j];
      }
      if (accumulate) c[cRow + p] += sum;
      else c[cRow + p] = sum;
    }
  }
}

class LayerParams {
  ln1Gamma: Float32Array;
  ln1Beta: Float32Array;
  wq: Float32Array;
  wk: Float32Array;
  wv: Float32Array;
  wo: Float32Array;
  ln2Gamma: Float32Array;
  ln2Beta: Float32Array;
  w1: Float32Array;
  b1: Float32Array;
  w2: Float32Array;
  b2: Float32Array;

  constructor(dModel: number, dFf: number, zeroInit = false) {
    this.ln1Gamma = new Float32Array(dModel).fill(zeroInit ? 0 : 1);
    this.ln1Beta = new Float32Array(dModel);
    this.wq = new Float32Array(dModel * dModel);
    this.wk = new Float32Array(dModel * dModel);
    this.wv = new Float32Array(dModel * dModel);
    this.wo = new Float32Array(dModel * dModel);
    this.ln2Gamma = new Float32Array(dModel).fill(zeroInit ? 0 : 1);
    this.ln2Beta = new Float32Array(dModel);
    this.w1 = new Float32Array(dModel * dFf);
    this.b1 = new Float32Array(dFf);
    this.w2 = new Float32Array(dFf * dModel);
    this.b2 = new Float32Array(dModel);
  }

  parameterCount(): number {
    return (
      this.ln1Gamma.length +
      this.ln1Beta.length +
      this.wq.length +
      this.wk.length +
      this.wv.length +
      this.wo.length +
      this.ln2Gamma.length +
      this.ln2Beta.length +
      this.w1.length +
      this.b1.length +
      this.w2.length +
      this.b2.length
    );
  }

  zero() {
    this.ln1Gamma.fill(0);
    this.ln1Beta.fill(0);
    this.wq.fill(0);
    this.wk.fill(0);
    this.wv.fill(0);
    this.wo.fill(0);
    this.ln2Gamma.fill(0);
    this.ln2Beta.fill(0);
    this.w1.fill(0);
    this.b1.fill(0);
    this.w2.fill(0);
    this.b2.fill(0);
  }

  sumSq(): number {
    return (
      sumSq(this.ln1Gamma) +
      sumSq(this.ln1Beta) +
      sumSq(this.wq) +
      sumSq(this.wk) +
      sumSq(this.wv) +
      sumSq(this.wo) +
      sumSq(this.ln2Gamma) +
      sumSq(this.ln2Beta) +
      sumSq(this.w1) +
      sumSq(this.b1) +
      sumSq(this.w2) +
      sumSq(this.b2)
    );
  }
}

export interface SerializedTransformerCheckpoint {
  magic: string;
  version: number;
  vocabSize: number;
  contextLength: number;
  nLayers: number;
  nHeads: number;
  dModel: number;
  dFf: number;
  epoch: number;
  step: number;
  adamStep: number;
  tokEmb: number[];
  posEmb: number[];
  lnFGamma: number[];
  lnFBeta: number[];
  layers: Array<{
    ln1Gamma: number[];
    ln1Beta: number[];
    wq: number[];
    wk: number[];
    wv: number[];
    wo: number[];
    ln2Gamma: number[];
    ln2Beta: number[];
    w1: number[];
    b1: number[];
    w2: number[];
    b2: number[];
  }>;
}

export class LocalTransformerLM {
  readonly vocabSize: number;
  readonly contextLength: number;
  readonly nLayers: number;
  readonly nHeads: number;
  readonly dModel: number;
  readonly dFf: number;
  readonly headDim: number;

  tokEmb: Float32Array;
  posEmb: Float32Array;
  layers: LayerParams[];
  lnFGamma: Float32Array;
  lnFBeta: Float32Array;

  gTokEmb: Float32Array;
  gPosEmb: Float32Array;
  gLayers: LayerParams[];
  gLnFGamma: Float32Array;
  gLnFBeta: Float32Array;

  private mTokEmb: Float32Array;
  private vTokEmb: Float32Array;
  private mPosEmb: Float32Array;
  private vPosEmb: Float32Array;
  private mLayers: LayerParams[];
  private vLayers: LayerParams[];
  private mLnFGamma: Float32Array;
  private vLnFGamma: Float32Array;
  private mLnFBeta: Float32Array;
  private vLnFBeta: Float32Array;

  adamStep = 0;

  constructor(
    vocabSize: number,
    contextLength: number,
    nLayers: number,
    nHeads: number,
    dModel: number,
    dFf: number,
    seed = 42
  ) {
    if (dModel % nHeads !== 0) {
      throw new Error(`dModel (${dModel}) debe ser divisible por nHeads (${nHeads})`);
    }
    this.vocabSize = vocabSize;
    this.contextLength = contextLength;
    this.nLayers = nLayers;
    this.nHeads = nHeads;
    this.dModel = dModel;
    this.dFf = dFf;
    this.headDim = dModel / nHeads;

    this.tokEmb = new Float32Array(vocabSize * dModel);
    this.posEmb = new Float32Array(contextLength * dModel);
    this.layers = Array.from({ length: nLayers }, () => new LayerParams(dModel, dFf));
    this.lnFGamma = new Float32Array(dModel).fill(1);
    this.lnFBeta = new Float32Array(dModel);

    this.gTokEmb = new Float32Array(this.tokEmb.length);
    this.gPosEmb = new Float32Array(this.posEmb.length);
    this.gLayers = Array.from({ length: nLayers }, () => new LayerParams(dModel, dFf, true));
    this.gLnFGamma = new Float32Array(dModel);
    this.gLnFBeta = new Float32Array(dModel);

    this.mTokEmb = new Float32Array(this.tokEmb.length);
    this.vTokEmb = new Float32Array(this.tokEmb.length);
    this.mPosEmb = new Float32Array(this.posEmb.length);
    this.vPosEmb = new Float32Array(this.posEmb.length);
    this.mLayers = Array.from({ length: nLayers }, () => new LayerParams(dModel, dFf, true));
    this.vLayers = Array.from({ length: nLayers }, () => new LayerParams(dModel, dFf, true));
    this.mLnFGamma = new Float32Array(dModel);
    this.vLnFGamma = new Float32Array(dModel);
    this.mLnFBeta = new Float32Array(dModel);
    this.vLnFBeta = new Float32Array(dModel);

    const rng = new SeededRng(seed);
    initNormal(this.tokEmb, rng, 0.02);
    initNormal(this.posEmb, rng, 0.02);
    const projStd = 0.02 / Math.sqrt(2.0 * nLayers);
    for (const layer of this.layers) {
      initNormal(layer.wq, rng, 0.02);
      initNormal(layer.wk, rng, 0.02);
      initNormal(layer.wv, rng, 0.02);
      initNormal(layer.wo, rng, projStd);
      initNormal(layer.w1, rng, 0.02);
      initNormal(layer.w2, rng, projStd);
    }
  }

  parameterCount(): number {
    let total =
      this.tokEmb.length +
      this.posEmb.length +
      this.lnFGamma.length +
      this.lnFBeta.length;
    for (const l of this.layers) total += l.parameterCount();
    return total;
  }

  zeroGradients() {
    this.gTokEmb.fill(0);
    this.gPosEmb.fill(0);
    this.gLnFGamma.fill(0);
    this.gLnFBeta.fill(0);
    for (const g of this.gLayers) g.zero();
  }

  forwardBackwardSequence(
    inputIds: Int32Array | number[],
    targetIds: Int32Array | number[] | null,
    lossScale = 1.0,
    accumulateGrad = targetIds !== null
  ): { loss: number; logits: Float32Array } {
    const tLen = Math.min(inputIds.length, this.contextLength);
    const { nLayers, dModel, nHeads, dFf, headDim, vocabSize } = this;

    const layerInput = Array.from({ length: nLayers }, () => new Float32Array(tLen * dModel));
    const ln1Out = Array.from({ length: nLayers }, () => new Float32Array(tLen * dModel));
    const ln1XHat = Array.from({ length: nLayers }, () => new Float32Array(tLen * dModel));
    const ln1InvStd = Array.from({ length: nLayers }, () => new Float32Array(tLen));
    const q = Array.from({ length: nLayers }, () => new Float32Array(tLen * dModel));
    const k = Array.from({ length: nLayers }, () => new Float32Array(tLen * dModel));
    const v = Array.from({ length: nLayers }, () => new Float32Array(tLen * dModel));
    const attnProbs = Array.from({ length: nLayers }, () => new Float32Array(nHeads * tLen * tLen));
    const attnCtx = Array.from({ length: nLayers }, () => new Float32Array(tLen * dModel));
    const u = Array.from({ length: nLayers }, () => new Float32Array(tLen * dModel));
    const ln2Out = Array.from({ length: nLayers }, () => new Float32Array(tLen * dModel));
    const ln2XHat = Array.from({ length: nLayers }, () => new Float32Array(tLen * dModel));
    const ln2InvStd = Array.from({ length: nLayers }, () => new Float32Array(tLen));
    const z1 = Array.from({ length: nLayers }, () => new Float32Array(tLen * dFf));
    const geluOut = Array.from({ length: nLayers }, () => new Float32Array(tLen * dFf));
    const finalHidden = new Float32Array(tLen * dModel);
    const lnFOut = new Float32Array(tLen * dModel);
    const lnFXHat = new Float32Array(tLen * dModel);
    const lnFInvStd = new Float32Array(tLen);

    const h0 = layerInput[0];
    for (let t = 0; t < tLen; t++) {
      const tokId = Math.max(0, Math.min(vocabSize - 1, inputIds[t]));
      const tokOff = tokId * dModel;
      const posOff = t * dModel;
      for (let d = 0; d < dModel; d++) {
        h0[posOff + d] = this.tokEmb[tokOff + d] + this.posEmb[posOff + d];
      }
    }

    for (let l = 0; l < nLayers; l++) {
      const lp = this.layers[l];
      const hIn = layerInput[l];
      const hOut = l + 1 < nLayers ? layerInput[l + 1] : finalHidden;

      layerNormForward(
        hIn,
        lp.ln1Gamma,
        lp.ln1Beta,
        tLen,
        dModel,
        ln1Out[l],
        ln1XHat[l],
        ln1InvStd[l]
      );

      matmul(ln1Out[l], lp.wq, q[l], tLen, dModel, dModel);
      matmul(ln1Out[l], lp.wk, k[l], tLen, dModel, dModel);
      matmul(ln1Out[l], lp.wv, v[l], tLen, dModel, dModel);

      const scale = 1.0 / Math.sqrt(headDim);
      const qArr = q[l];
      const kArr = k[l];
      const vArr = v[l];
      const probsArr = attnProbs[l];
      const ctxArr = attnCtx[l];

      for (let h = 0; h < nHeads; h++) {
        const hOff = h * headDim;
        const headProbBase = h * tLen * tLen;
        for (let t = 0; t < tLen; t++) {
          const qBase = t * dModel + hOff;
          const rowProbBase = headProbBase + t * tLen;
          let maxScore = -Infinity;
          for (let s = 0; s <= t; s++) {
            const kBase = s * dModel + hOff;
            let dot = 0;
            for (let kk = 0; kk < headDim; kk++) {
              dot += qArr[qBase + kk] * kArr[kBase + kk];
            }
            const sc = dot * scale;
            probsArr[rowProbBase + s] = sc;
            if (sc > maxScore) maxScore = sc;
          }
          let sumExp = 0;
          for (let s = 0; s <= t; s++) {
            const e = Math.exp(probsArr[rowProbBase + s] - maxScore);
            probsArr[rowProbBase + s] = e;
            sumExp += e;
          }
          const invSum = 1.0 / (sumExp + 1e-12);
          for (let s = 0; s <= t; s++) {
            const p = probsArr[rowProbBase + s] * invSum;
            probsArr[rowProbBase + s] = p;
            const vBase = s * dModel + hOff;
            for (let kk = 0; kk < headDim; kk++) {
              ctxArr[qBase + kk] += p * vArr[vBase + kk];
            }
          }
        }
      }

      matmul(ctxArr, lp.wo, u[l], tLen, dModel, dModel);
      const uArr = u[l];
      for (let i = 0; i < uArr.length; i++) uArr[i] += hIn[i];

      layerNormForward(
        uArr,
        lp.ln2Gamma,
        lp.ln2Beta,
        tLen,
        dModel,
        ln2Out[l],
        ln2XHat[l],
        ln2InvStd[l]
      );

      matmulPlusBias(ln2Out[l], lp.w1, lp.b1, z1[l], tLen, dModel, dFf);
      const z1Arr = z1[l];
      const geluArr = geluOut[l];
      for (let i = 0; i < z1Arr.length; i++) geluArr[i] = gelu(z1Arr[i]);
      matmulPlusBias(geluArr, lp.w2, lp.b2, hOut, tLen, dFf, dModel);
      for (let i = 0; i < hOut.length; i++) hOut[i] += uArr[i];
    }

    layerNormForward(
      finalHidden,
      this.lnFGamma,
      this.lnFBeta,
      tLen,
      dModel,
      lnFOut,
      lnFXHat,
      lnFInvStd
    );

    const logits = new Float32Array(tLen * vocabSize);
    for (let t = 0; t < tLen; t++) {
      const hOff = t * dModel;
      const lOff = t * vocabSize;
      for (let vv = 0; vv < vocabSize; vv++) {
        const eOff = vv * dModel;
        let sum = 0;
        for (let d = 0; d < dModel; d++) {
          sum += lnFOut[hOff + d] * this.tokEmb[eOff + d];
        }
        logits[lOff + vv] = sum;
      }
    }

    if (!targetIds) return { loss: 0, logits };

    let totalLoss = 0;
    let validCount = 0;
    const dLogits = new Float32Array(tLen * vocabSize);
    for (let t = 0; t < tLen; t++) {
      const target = targetIds[t];
      if (target === PAD_ID || target < 0 || target >= vocabSize) continue;
      validCount++;
      const lOff = t * vocabSize;
      let maxLogit = -Infinity;
      for (let vv = 0; vv < vocabSize; vv++) {
        if (logits[lOff + vv] > maxLogit) maxLogit = logits[lOff + vv];
      }
      let sumExp = 0;
      for (let vv = 0; vv < vocabSize; vv++) {
        const e = Math.exp(logits[lOff + vv] - maxLogit);
        dLogits[lOff + vv] = e;
        sumExp += e;
      }
      const invSum = 1.0 / (sumExp + 1e-12);
      for (let vv = 0; vv < vocabSize; vv++) {
        dLogits[lOff + vv] *= invSum;
      }
      const targetProb = dLogits[lOff + target];
      totalLoss += -Math.log(targetProb + 1e-12);

      if (accumulateGrad) {
        for (let vv = 0; vv < vocabSize; vv++) {
          const targetInd = vv === target ? 1.0 : 0.0;
          dLogits[lOff + vv] = (dLogits[lOff + vv] - targetInd) * lossScale;
        }
      }
    }

    const meanLoss = validCount > 0 ? totalLoss / validCount : 0;
    if (!accumulateGrad || validCount === 0) return { loss: meanLoss, logits };

    const dLnFOut = new Float32Array(tLen * dModel);
    for (let t = 0; t < tLen; t++) {
      const tgt = targetIds[t];
      if (tgt === PAD_ID || tgt < 0 || tgt >= vocabSize) continue;
      const hOff = t * dModel;
      const lOff = t * vocabSize;
      for (let vv = 0; vv < vocabSize; vv++) {
        const dl = dLogits[lOff + vv];
        if (dl === 0) continue;
        const eOff = vv * dModel;
        for (let d = 0; d < dModel; d++) {
          dLnFOut[hOff + d] += dl * this.tokEmb[eOff + d];
          this.gTokEmb[eOff + d] += dl * lnFOut[hOff + d];
        }
      }
    }

    let dH = new Float32Array(tLen * dModel);
    layerNormBackward(
      dLnFOut,
      lnFXHat,
      lnFInvStd,
      this.lnFGamma,
      tLen,
      dModel,
      dH,
      this.gLnFGamma,
      this.gLnFBeta
    );

    const dU = new Float32Array(tLen * dModel);
    const dGelU = new Float32Array(tLen * dFf);
    const dZ1 = new Float32Array(tLen * dFf);
    const dLn2Out = new Float32Array(tLen * dModel);
    const dAttnCtx = new Float32Array(tLen * dModel);
    const dQ = new Float32Array(tLen * dModel);
    const dK = new Float32Array(tLen * dModel);
    const dV = new Float32Array(tLen * dModel);
    const dLn1Out = new Float32Array(tLen * dModel);
    const dHPrev = new Float32Array(tLen * dModel);
    const dp = new Float32Array(tLen);

    for (let l = nLayers - 1; l >= 0; l--) {
      const lp = this.layers[l];
      const gp = this.gLayers[l];

      dU.set(dH);
      for (let t = 0; t < tLen; t++) {
        const off = t * dModel;
        for (let d = 0; d < dModel; d++) gp.b2[d] += dH[off + d];
      }
      matmulTransposeA(geluOut[l], dH, gp.w2, tLen, dFf, dModel, true);
      matmulTransposeB(dH, lp.w2, dGelU, tLen, dModel, dFf);

      const z1Arr = z1[l];
      for (let i = 0; i < dZ1.length; i++) {
        dZ1[i] = dGelU[i] * geluGrad(z1Arr[i]);
      }
      for (let t = 0; t < tLen; t++) {
        const off = t * dFf;
        for (let f = 0; f < dFf; f++) gp.b1[f] += dZ1[off + f];
      }
      matmulTransposeA(ln2Out[l], dZ1, gp.w1, tLen, dModel, dFf, true);
      matmulTransposeB(dZ1, lp.w1, dLn2Out, tLen, dFf, dModel);

      layerNormBackward(
        dLn2Out,
        ln2XHat[l],
        ln2InvStd[l],
        lp.ln2Gamma,
        tLen,
        dModel,
        dU,
        gp.ln2Gamma,
        gp.ln2Beta,
        true
      );

      dHPrev.set(dU);
      matmulTransposeA(attnCtx[l], dU, gp.wo, tLen, dModel, dModel, true);
      matmulTransposeB(dU, lp.wo, dAttnCtx, tLen, dModel, dModel);

      dQ.fill(0);
      dK.fill(0);
      dV.fill(0);
      const scale = 1.0 / Math.sqrt(headDim);
      const qArr = q[l];
      const kArr = k[l];
      const vArr = v[l];
      const probsArr = attnProbs[l];

      for (let h = 0; h < nHeads; h++) {
        const hOff = h * headDim;
        const headProbBase = h * tLen * tLen;
        for (let t = 0; t < tLen; t++) {
          const qBase = t * dModel + hOff;
          const rowProbBase = headProbBase + t * tLen;
          let dot = 0;
          for (let s = 0; s <= t; s++) {
            const p = probsArr[rowProbBase + s];
            const vBase = s * dModel + hOff;
            let dpVal = 0;
            for (let kk = 0; kk < headDim; kk++) {
              const dOutVal = dAttnCtx[qBase + kk];
              dpVal += dOutVal * vArr[vBase + kk];
              dV[vBase + kk] += p * dOutVal;
            }
            dp[s] = dpVal;
            dot += p * dpVal;
          }
          for (let s = 0; s <= t; s++) {
            const p = probsArr[rowProbBase + s];
            const dScore = p * (dp[s] - dot) * scale;
            const kBase = s * dModel + hOff;
            for (let kk = 0; kk < headDim; kk++) {
              dQ[qBase + kk] += dScore * kArr[kBase + kk];
              dK[kBase + kk] += dScore * qArr[qBase + kk];
            }
          }
        }
      }

      matmulTransposeA(ln1Out[l], dQ, gp.wq, tLen, dModel, dModel, true);
      matmulTransposeA(ln1Out[l], dK, gp.wk, tLen, dModel, dModel, true);
      matmulTransposeA(ln1Out[l], dV, gp.wv, tLen, dModel, dModel, true);

      dLn1Out.fill(0);
      matmulTransposeB(dQ, lp.wq, dLn1Out, tLen, dModel, dModel, true);
      matmulTransposeB(dK, lp.wk, dLn1Out, tLen, dModel, dModel, true);
      matmulTransposeB(dV, lp.wv, dLn1Out, tLen, dModel, dModel, true);

      layerNormBackward(
        dLn1Out,
        ln1XHat[l],
        ln1InvStd[l],
        lp.ln1Gamma,
        tLen,
        dModel,
        dHPrev,
        gp.ln1Gamma,
        gp.ln1Beta,
        true
      );

      dH.set(dHPrev);
    }

    for (let t = 0; t < tLen; t++) {
      const tokId = Math.max(0, Math.min(vocabSize - 1, inputIds[t]));
      const tokOff = tokId * dModel;
      const posOff = t * dModel;
      for (let d = 0; d < dModel; d++) {
        const g = dH[posOff + d];
        this.gTokEmb[tokOff + d] += g;
        this.gPosEmb[posOff + d] += g;
      }
    }

    return { loss: meanLoss, logits };
  }

  trainBatch(
    batchInputs: Int32Array[],
    batchTargets: Int32Array[],
    lr: number,
    gradClip = 1.0,
    weightDecay = 0.01
  ): number {
    this.zeroGradients();
    let validTokens = 0;
    for (const tgt of batchTargets) {
      for (let t = 0; t < tgt.length; t++) {
        if (tgt[t] !== PAD_ID) validTokens++;
      }
    }
    if (validTokens === 0) return 0;

    const scale = 1.0 / validTokens;
    let lossSum = 0;
    for (let b = 0; b < batchInputs.length; b++) {
      const { loss } = this.forwardBackwardSequence(
        batchInputs[b],
        batchTargets[b],
        scale,
        true
      );
      lossSum += loss;
    }

    this.clipAndAdamW(lr, gradClip, weightDecay);
    return batchInputs.length > 0 ? lossSum / batchInputs.length : 0;
  }

  clipAndAdamW(lr: number, gradClip = 1.0, weightDecay = 0.01) {
    let sqNorm =
      sumSq(this.gTokEmb) +
      sumSq(this.gPosEmb) +
      sumSq(this.gLnFGamma) +
      sumSq(this.gLnFBeta);
    for (const gl of this.gLayers) sqNorm += gl.sumSq();
    const norm = Math.sqrt(sqNorm);
    const clipScale = norm > gradClip && norm > 1e-8 ? gradClip / norm : 1.0;

    this.adamStep++;
    const b1 = 0.9;
    const b2 = 0.98;
    const eps = 1e-8;
    const bc1 = 1.0 - Math.pow(b1, this.adamStep);
    const bc2 = 1.0 - Math.pow(b2, this.adamStep);

    adamUpdate(this.tokEmb, this.gTokEmb, this.mTokEmb, this.vTokEmb, lr, clipScale, 0, b1, b2, eps, bc1, bc2);
    adamUpdate(this.posEmb, this.gPosEmb, this.mPosEmb, this.vPosEmb, lr, clipScale, 0, b1, b2, eps, bc1, bc2);
    adamUpdate(this.lnFGamma, this.gLnFGamma, this.mLnFGamma, this.vLnFGamma, lr, clipScale, 0, b1, b2, eps, bc1, bc2);
    adamUpdate(this.lnFBeta, this.gLnFBeta, this.mLnFBeta, this.vLnFBeta, lr, clipScale, 0, b1, b2, eps, bc1, bc2);

    for (let i = 0; i < this.nLayers; i++) {
      const p = this.layers[i];
      const g = this.gLayers[i];
      const m = this.mLayers[i];
      const v = this.vLayers[i];
      adamUpdate(p.ln1Gamma, g.ln1Gamma, m.ln1Gamma, v.ln1Gamma, lr, clipScale, 0, b1, b2, eps, bc1, bc2);
      adamUpdate(p.ln1Beta, g.ln1Beta, m.ln1Beta, v.ln1Beta, lr, clipScale, 0, b1, b2, eps, bc1, bc2);
      adamUpdate(p.wq, g.wq, m.wq, v.wq, lr, clipScale, weightDecay, b1, b2, eps, bc1, bc2);
      adamUpdate(p.wk, g.wk, m.wk, v.wk, lr, clipScale, weightDecay, b1, b2, eps, bc1, bc2);
      adamUpdate(p.wv, g.wv, m.wv, v.wv, lr, clipScale, weightDecay, b1, b2, eps, bc1, bc2);
      adamUpdate(p.wo, g.wo, m.wo, v.wo, lr, clipScale, weightDecay, b1, b2, eps, bc1, bc2);
      adamUpdate(p.ln2Gamma, g.ln2Gamma, m.ln2Gamma, v.ln2Gamma, lr, clipScale, 0, b1, b2, eps, bc1, bc2);
      adamUpdate(p.ln2Beta, g.ln2Beta, m.ln2Beta, v.ln2Beta, lr, clipScale, 0, b1, b2, eps, bc1, bc2);
      adamUpdate(p.w1, g.w1, m.w1, v.w1, lr, clipScale, weightDecay, b1, b2, eps, bc1, bc2);
      adamUpdate(p.b1, g.b1, m.b1, v.b1, lr, clipScale, 0, b1, b2, eps, bc1, bc2);
      adamUpdate(p.w2, g.w2, m.w2, v.w2, lr, clipScale, weightDecay, b1, b2, eps, bc1, bc2);
      adamUpdate(p.b2, g.b2, m.b2, v.b2, lr, clipScale, 0, b1, b2, eps, bc1, bc2);
    }
  }

  generate(
    promptIds: ArrayLike<number>,
    opts: {
      maxNewTokens?: number;
      temperature?: number;
      topK?: number;
      topP?: number;
      repetitionPenalty?: number;
      minNewTokens?: number;
      stopTokenId?: number;
      seed?: number;
    } = {}
  ): number[] {
    const maxNewTokens = opts.maxNewTokens ?? 64;
    const temperature = opts.temperature ?? 0.65;
    const topK = opts.topK ?? 20;
    const topP = opts.topP ?? 0.9;
    const repetitionPenalty = opts.repetitionPenalty ?? 1.18;
    const minNewTokens = opts.minNewTokens ?? 4;
    const stopTokenId = opts.stopTokenId ?? EOS_ID;
    const rng = new SeededRng(opts.seed ?? Date.now());

    const current: number[] = Array.from(promptIds);
    if (current.length === 0) current.push(BOS_ID);
    const generated: number[] = [];

    for (let step = 0; step < maxNewTokens; step++) {
      const start = Math.max(0, current.length - this.contextLength);
      const window = current.slice(start);
      const { logits } = this.forwardBackwardSequence(window, null, 1.0, false);
      const offset = (window.length - 1) * this.vocabSize;
      const allowStop = step >= minNewTokens;

      const nextToken = this.sampleNextToken(
        logits,
        offset,
        current,
        temperature,
        topK,
        topP,
        repetitionPenalty,
        stopTokenId,
        allowStop,
        rng
      );
      if (nextToken === stopTokenId && allowStop) break;
      current.push(nextToken);
      generated.push(nextToken);
    }
    return generated;
  }

  private sampleNextToken(
    logits: Float32Array,
    offset: number,
    recentTokens: number[],
    temperature: number,
    topK: number,
    topP: number,
    repetitionPenalty: number,
    stopTokenId: number,
    allowStop: boolean,
    rng: SeededRng
  ): number {
    const recentSet = new Set(recentTokens.slice(-32));
    const adjusted = (v: number) => {
      let score = logits[offset + v];
      if (repetitionPenalty > 1.0 && recentSet.has(v)) {
        score = score > 0 ? score / repetitionPenalty : score * repetitionPenalty;
      }
      return score;
    };
    const isForbidden = (v: number) =>
      v === PAD_ID ||
      v === BOS_ID ||
      v === UNK_ID ||
      (!allowStop && v === stopTokenId);

    if (temperature <= 0.05) {
      let bestIdx = 4;
      let bestVal = -Infinity;
      for (let v = 0; v < this.vocabSize; v++) {
        if (isForbidden(v)) continue;
        const sc = adjusted(v);
        if (sc > bestVal) {
          bestVal = sc;
          bestIdx = v;
        }
      }
      return bestIdx;
    }

    const k = Math.max(1, Math.min(this.vocabSize, topK));
    const topIndices = new Int32Array(k).fill(-1);
    const topValues = new Float32Array(k).fill(-Infinity);

    for (let v = 0; v < this.vocabSize; v++) {
      if (isForbidden(v)) continue;
      const scaled = adjusted(v) / temperature;
      if (scaled > topValues[k - 1]) {
        let pos = k - 1;
        while (pos > 0 && scaled > topValues[pos - 1]) {
          topValues[pos] = topValues[pos - 1];
          topIndices[pos] = topIndices[pos - 1];
          pos--;
        }
        topValues[pos] = scaled;
        topIndices[pos] = v;
      }
    }

    const maxV = topValues[0];
    const probs = new Float32Array(k);
    let sum = 0;
    for (let i = 0; i < k; i++) {
      if (topIndices[i] < 0 || !Number.isFinite(topValues[i])) continue;
      const e = Math.exp(topValues[i] - maxV);
      probs[i] = e;
      sum += e;
    }
    if (sum <= 0) return Math.max(4, topIndices[0]);

    const clampedP = Math.max(0.1, Math.min(1.0, topP));
    let cumulative = 0;
    let nucleusCount = 0;
    let nucleusSum = 0;
    for (let i = 0; i < k; i++) {
      if (topIndices[i] < 0) break;
      const p = probs[i] / sum;
      probs[i] = p;
      cumulative += p;
      nucleusSum += p;
      nucleusCount = i + 1;
      if (cumulative >= clampedP && nucleusCount >= 1) break;
    }

    let r = rng.next() * nucleusSum;
    for (let i = 0; i < nucleusCount; i++) {
      r -= probs[i];
      if (r <= 0 && topIndices[i] >= 0) return topIndices[i];
    }
    return Math.max(4, topIndices[0]);
  }

  toCheckpoint(epoch: number, step: number): SerializedTransformerCheckpoint {
    return {
      magic: 'WCNF',
      version: 1,
      vocabSize: this.vocabSize,
      contextLength: this.contextLength,
      nLayers: this.nLayers,
      nHeads: this.nHeads,
      dModel: this.dModel,
      dFf: this.dFf,
      epoch,
      step,
      adamStep: this.adamStep,
      tokEmb: Array.from(this.tokEmb),
      posEmb: Array.from(this.posEmb),
      lnFGamma: Array.from(this.lnFGamma),
      lnFBeta: Array.from(this.lnFBeta),
      layers: this.layers.map((l) => ({
        ln1Gamma: Array.from(l.ln1Gamma),
        ln1Beta: Array.from(l.ln1Beta),
        wq: Array.from(l.wq),
        wk: Array.from(l.wk),
        wv: Array.from(l.wv),
        wo: Array.from(l.wo),
        ln2Gamma: Array.from(l.ln2Gamma),
        ln2Beta: Array.from(l.ln2Beta),
        w1: Array.from(l.w1),
        b1: Array.from(l.b1),
        w2: Array.from(l.w2),
        b2: Array.from(l.b2),
      })),
    };
  }

  static fromCheckpoint(ckpt: SerializedTransformerCheckpoint): {
    lm: LocalTransformerLM;
    epoch: number;
    step: number;
  } {
    const lm = new LocalTransformerLM(
      ckpt.vocabSize,
      ckpt.contextLength,
      ckpt.nLayers,
      ckpt.nHeads,
      ckpt.dModel,
      ckpt.dFf
    );
    lm.adamStep = ckpt.adamStep;
    lm.tokEmb.set(ckpt.tokEmb);
    lm.posEmb.set(ckpt.posEmb);
    lm.lnFGamma.set(ckpt.lnFGamma);
    lm.lnFBeta.set(ckpt.lnFBeta);
    ckpt.layers.forEach((src, i) => {
      const dst = lm.layers[i];
      dst.ln1Gamma.set(src.ln1Gamma);
      dst.ln1Beta.set(src.ln1Beta);
      dst.wq.set(src.wq);
      dst.wk.set(src.wk);
      dst.wv.set(src.wv);
      dst.wo.set(src.wo);
      dst.ln2Gamma.set(src.ln2Gamma);
      dst.ln2Beta.set(src.ln2Beta);
      dst.w1.set(src.w1);
      dst.b1.set(src.b1);
      dst.w2.set(src.w2);
      dst.b2.set(src.b2);
    });
    return { lm, epoch: ckpt.epoch, step: ckpt.step };
  }
}
