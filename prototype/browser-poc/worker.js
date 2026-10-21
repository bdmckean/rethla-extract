import { pipeline, env } from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3";

const post = (type, data) => self.postMessage({ type, ...data });

self.onmessage = async ({ data }) => {
  const { audio, model, dtype, language, wordTs } = data;
  try {
    const t0 = performance.now();
    const asr = await pipeline("automatic-speech-recognition", model, {
      device: "webgpu",
      dtype,
      progress_callback: (p) => p.status === "progress" && post("dl", { file: p.file, pct: p.progress }),
    });
    const loadSec = (performance.now() - t0) / 1000;
    post("log", { msg: `model loaded in ${loadSec.toFixed(1)}s` });
    const t1 = performance.now();
    const out = await asr(audio, {
      language,
      task: "transcribe",
      chunk_length_s: 30,
      stride_length_s: 5,
      return_timestamps: wordTs ? "word" : true,
    });
    const asrSec = (performance.now() - t1) / 1000;
    post("done", { out, loadSec, asrSec, audioSec: audio.length / 16000 });
  } catch (e) {
    post("error", { msg: String(e && e.stack || e) });
  }
};
