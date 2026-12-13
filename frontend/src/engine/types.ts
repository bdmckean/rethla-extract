// The extraction engine contract. The hosted v1 engine runs in the browser (WebGPU); a later
// premium tier on our own compute can implement the same interface without touching the screens.

export type Turn = { start: number; end: number; speaker: number; text: string }

export type ExtractionResult = {
  turns: Turn[]
  audioSeconds: number
  elapsedSeconds: number
  /** Number of distinct speakers found. */
  speakers: number
}

export type Progress =
  | { stage: 'decode' }
  | { stage: 'download'; file: string; pct: number }
  | { stage: 'transcribe' }
  | { stage: 'diarize' }
  | { stage: 'merge' }

export type EngineOptions = {
  /** ISO 639-1 code of the spoken language, e.g. "es". */
  language: string
  /** Known number of speakers, or 0 to let the engine decide. */
  speakers: number
}

/** Why this browser cannot run the engine: no WebGPU at all, or WebGPU without a usable graphics device. */
export type Support = { ok: true } | { ok: false; reason: 'no-webgpu' | 'no-adapter' }

export interface Engine {
  checkSupport(): Promise<Support>
  run(file: File, options: EngineOptions, onProgress: (p: Progress) => void, signal?: AbortSignal): Promise<ExtractionResult>
}
