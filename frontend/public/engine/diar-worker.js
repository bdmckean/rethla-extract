import { AutoProcessor, AutoModelForAudioFrameClassification, AutoModel } from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4";

const post = (type, data) => self.postMessage({ type, ...data });
const SR = 16000;

function l2(v) { let n = 0; for (const x of v) n += x * x; n = Math.sqrt(n) || 1; return Float32Array.from(v, (x) => x / n); }
const cos = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

// average-linkage agglomerative clustering (cosine distance) on a subsample of the longest segments,
// then every segment is assigned to the nearest cluster centroid. Keeps cost O(m^3) with m <= MAXSUB.
const MAXSUB = 500;
function cluster(embs, weights, k, thr) {
  const idx = embs.map((_, i) => i).sort((a, b) => weights[b] - weights[a]).slice(0, MAXSUB);
  const m = idx.length;
  const D = Array.from({ length: m }, (_, i) => Float64Array.from({ length: m }, (_, j) => 1 - cos(embs[idx[i]], embs[idx[j]])));
  const members = idx.map((_, i) => [i]), alive = new Set(idx.map((_, i) => i));
  while (alive.size > 1) {
    let bi = -1, bj = -1, bd = Infinity;
    for (const i of alive) for (const j of alive) if (j > i && D[i][j] < bd) { bd = D[i][j]; bi = i; bj = j; }
    if (k ? alive.size <= k : bd > thr) break;
    const ni = members[bi].length, nj = members[bj].length;
    for (const x of alive) if (x !== bi && x !== bj) { D[bi][x] = D[x][bi] = (D[bi][x] * ni + D[bj][x] * nj) / (ni + nj); }
    members[bi] = members[bi].concat(members[bj]); alive.delete(bj);
  }
  const cents = [...alive].map((c) => {
    const v = new Float32Array(embs[0].length);
    for (const i of members[c]) for (let d = 0; d < v.length; d++) v[d] += embs[idx[i]][d];
    return l2(v);
  });
  return embs.map((e) => { let b = 0, bs = -2; cents.forEach((c, ci) => { const sc = cos(e, c); if (sc > bs) { bs = sc; b = ci; } }); return b; });
}

self.onmessage = async ({ data }) => {
  const { audio, device, k, thr, embModel } = data;
  try {
    const t0 = performance.now();
    const segP = await AutoProcessor.from_pretrained("onnx-community/pyannote-segmentation-3.0");
    const segM = await AutoModelForAudioFrameClassification.from_pretrained("onnx-community/pyannote-segmentation-3.0", { device, dtype: "fp32" });
    const embP = await AutoProcessor.from_pretrained(embModel);
    const embM = await AutoModel.from_pretrained(embModel, { device, dtype: "fp32" });
    const loadSec = (performance.now() - t0) / 1000;
    post("log", { msg: `models loaded ${loadSec.toFixed(1)}s` });

    // 1) segmentation on 10 s windows (powerset classes: 0 none, 1-3 single speaker, 4-6 overlaps)
    const t1 = performance.now();
    const WIN = 10 * SR, segs = [];
    for (let off = 0; off < audio.length; off += WIN) {
      const chunk = audio.subarray(off, Math.min(off + WIN, audio.length));
      if (chunk.length < SR) break;
      const { logits } = await segM(await segP(chunk));
      const [, T, C] = logits.dims, d = logits.data, fr = chunk.length / SR / T;
      let cur = null;
      for (let t = 0; t <= T; t++) {
        let cls = -1;
        if (t < T) { let b = 0; for (let c = 1; c < C; c++) if (d[t * C + c] > d[t * C + b]) b = c; cls = b; }
        const spk = cls >= 1 && cls <= 3 ? cls : -1; // ignore silence + overlap frames
        if (cur && cur.spk !== spk) { cur.end = off / SR + t * fr; if (cur.spk > 0 && cur.end - cur.start >= 0.8) segs.push(cur); cur = null; }
        if (!cur && t < T) cur = { start: off / SR + t * fr, spk, win: off / SR };
      }
    }
    const segSec = (performance.now() - t1) / 1000;
    post("log", { msg: `${segs.length} local segments in ${segSec.toFixed(1)}s` });

    // 2) embedding per local segment
    const t2 = performance.now();
    const embs = [];
    for (const s of segs) {
      const clip = audio.subarray(Math.floor(s.start * SR), Math.floor(s.end * SR));
      const out = await embM(await embP(clip));
      const e = out.embeddings ?? out.logits ?? Object.values(out)[0];
      embs.push(l2(e.data));
    }
    const embSec = (performance.now() - t2) / 1000;

    // 3) cluster
    const t3 = performance.now();
    const lab = cluster(embs, segs.map((x) => x.end - x.start), k, thr);
    const clSec = (performance.now() - t3) / 1000;
    const timeline = segs.map((s, i) => ({ start: s.start, end: s.end, spk: lab[i] }));
    post("done", { timeline, loadSec, segSec, embSec, clSec, audioSec: audio.length / SR, nseg: segs.length, nclusters: Math.max(...lab) + 1 });
  } catch (e) { post("error", { msg: String((e && e.stack) || e) }); }
};
