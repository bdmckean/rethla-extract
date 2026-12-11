import type { Turn } from './types'

export type AsrChunk = { text: string; timestamp: [number, number | null] }
export type DiarSegment = { start: number; end: number; spk: number }

/**
 * Give each ASR chunk the speaker whose diarization segments overlap it most (the nearest segment when
 * none overlap), then join neighbouring chunks of the same speaker that are less than `gap` seconds apart.
 * Ported from prototype/browser-poc/pipeline.html.
 */
export function mergeSpeakers(chunks: AsrChunk[], timeline: DiarSegment[], gap = 2): Turn[] {
  const out: Turn[] = []
  for (const c of chunks) {
    const start = c.timestamp[0]
    const end = c.timestamp[1] ?? start + 2
    const overlap = new Map<number, number>()
    let nearest: number | null = null
    let nearestDistance = Infinity
    for (const t of timeline) {
      const o = Math.min(end, t.end) - Math.max(start, t.start)
      if (o > 0) overlap.set(t.spk, (overlap.get(t.spk) ?? 0) + o)
      const d = Math.max(t.start - end, start - t.end, 0)
      if (d < nearestDistance) {
        nearestDistance = d
        nearest = t.spk
      }
    }
    let speaker = nearest ?? 0
    let best = 0
    for (const [spk, o] of overlap) {
      if (o > best) {
        best = o
        speaker = spk
      }
    }
    const text = c.text.trim()
    const last = out[out.length - 1]
    if (last && last.speaker === speaker && start - last.end < gap) {
      last.end = end
      last.text += ' ' + text
    } else {
      out.push({ start, end, speaker, text })
    }
  }
  return out
}
