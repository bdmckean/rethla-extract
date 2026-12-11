import type { Turn } from './types'

export type SpeakerNames = Record<number, string>

export function speakerName(speaker: number, names: SpeakerNames): string {
  const custom = names[speaker]?.trim()
  return custom ? custom : `Speaker ${speaker + 1}`
}

function pad(n: number, width = 2): string {
  return String(Math.floor(n)).padStart(width, '0')
}

/** 75.5 -> "01:15" (or "1:01:15" past an hour). */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return h > 0 ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`
}

function srtTime(seconds: number): string {
  const ms = Math.round(Math.max(0, seconds) * 1000)
  return `${pad(ms / 3600000)}:${pad((ms % 3600000) / 60000)}:${pad((ms % 60000) / 1000)},${pad(ms % 1000, 3)}`
}

export function toText(turns: Turn[], names: SpeakerNames = {}): string {
  return turns.map((t) => `[${clock(t.start)}] ${speakerName(t.speaker, names)}: ${t.text}`).join('\n\n') + '\n'
}

export function toSrt(turns: Turn[], names: SpeakerNames = {}): string {
  return (
    turns
      .map((t, i) => `${i + 1}\n${srtTime(t.start)} --> ${srtTime(t.end)}\n${speakerName(t.speaker, names)}: ${t.text}`)
      .join('\n\n') + '\n'
  )
}

export function toJson(turns: Turn[], names: SpeakerNames = {}): string {
  return JSON.stringify(
    turns.map((t) => ({ start: t.start, end: t.end, speaker: speakerName(t.speaker, names), text: t.text })),
    null,
    2,
  )
}
