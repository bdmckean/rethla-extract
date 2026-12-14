import { mergeSpeakers, type AsrChunk, type DiarSegment } from './merge'
import type { Engine, EngineOptions, ExtractionResult, Progress, Support } from './types'

// Workers live in public/engine/ (moved from prototype/browser-poc). They load model code and weights from
// third-party CDNs at run time; the AUDIO never leaves the machine. See PLATFORM_V_INTEGRATION_CHECKLIST.md.
const ASR_WORKER = '/engine/asr-worker.js'
const DIAR_WORKER = '/engine/diar-worker.js'
const ASR_MODEL = 'onnx-community/whisper-large-v3-turbo'
const EMBEDDING_MODEL = 'onnx-community/wespeaker-voxceleb-resnet34-LM'
const SAMPLE_RATE = 16000

type WorkerMessage =
  | { type: 'dl'; file: string; pct: number }
  | { type: 'log'; msg: string }
  | { type: 'error'; msg: string }
  | ({ type: 'done' } & Record<string, unknown>)

function runWorker<T>(url: string, message: unknown, onProgress: (p: Progress) => void, signal?: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(url, { type: 'module' })
    const abort = () => {
      worker.terminate()
      reject(new DOMException('Extraction cancelled', 'AbortError'))
    }
    if (signal?.aborted) return abort()
    signal?.addEventListener('abort', abort, { once: true })
    worker.onmessage = ({ data }: MessageEvent<WorkerMessage>) => {
      if (data.type === 'dl') onProgress({ stage: 'download', file: data.file, pct: data.pct })
      else if (data.type === 'done') {
        worker.terminate()
        resolve(data as unknown as T)
      } else if (data.type === 'error') {
        worker.terminate()
        reject(new Error(data.msg))
      }
    }
    worker.onerror = (e) => {
      worker.terminate()
      reject(new Error(e.message || 'worker failed'))
    }
    worker.postMessage(message)
  })
}

async function decode(file: File): Promise<Float32Array> {
  const context = new AudioContext({ sampleRate: SAMPLE_RATE })
  try {
    const buffer = await context.decodeAudioData(await file.arrayBuffer())
    return buffer.getChannelData(0)
  } finally {
    void context.close()
  }
}

type GpuNavigator = { gpu?: { requestAdapter(): Promise<unknown | null> } }

/**
 * `navigator.gpu` exists in browsers that have WebGPU switched off or no usable GPU (seen in the first manual run:
 * "Failed to get GPU adapter"), so only a returned adapter proves the engine can run.
 */
export async function checkWebGpu(nav: GpuNavigator | undefined): Promise<Support> {
  if (!nav?.gpu) return { ok: false, reason: 'no-webgpu' }
  try {
    return (await nav.gpu.requestAdapter()) !== null ? { ok: true } : { ok: false, reason: 'no-adapter' }
  } catch {
    return { ok: false, reason: 'no-adapter' }
  }
}

export const browserEngine: Engine = {
  checkSupport: () => checkWebGpu(typeof navigator === 'undefined' ? undefined : (navigator as GpuNavigator)),

  async run(file, options: EngineOptions, onProgress, signal): Promise<ExtractionResult> {
    const started = performance.now()
    onProgress({ stage: 'decode' })
    const audio = await decode(file)

    onProgress({ stage: 'transcribe' })
    const asr = await runWorker<{ out: { chunks: AsrChunk[] } }>(
      ASR_WORKER,
      { audio: audio.slice(), model: ASR_MODEL, dtype: 'q4', language: options.language, wordTs: false },
      onProgress,
      signal,
    )

    onProgress({ stage: 'diarize' })
    const diar = await runWorker<{ timeline: DiarSegment[]; nclusters: number }>(
      DIAR_WORKER,
      { audio, device: 'webgpu', embModel: EMBEDDING_MODEL, k: options.speakers, thr: 0.5 },
      onProgress,
      signal,
    )

    onProgress({ stage: 'merge' })
    const turns = mergeSpeakers(asr.out.chunks, diar.timeline)
    return {
      turns,
      audioSeconds: audio.length / SAMPLE_RATE,
      elapsedSeconds: (performance.now() - started) / 1000,
      speakers: diar.nclusters,
    }
  },
}
