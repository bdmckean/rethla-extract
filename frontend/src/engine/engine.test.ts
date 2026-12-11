import { describe, expect, it } from 'vitest'
import { clock, speakerName, toSrt, toText } from './format'
import { mergeSpeakers } from './merge'

describe('mergeSpeakers', () => {
  const timeline = [
    { start: 0, end: 10, spk: 0 },
    { start: 10, end: 20, spk: 1 },
  ]

  it('assigns the speaker with the greatest overlap and joins neighbours', () => {
    const turns = mergeSpeakers(
      [
        { text: ' hola', timestamp: [0, 3] },
        { text: ' que tal', timestamp: [3, 6] },
        { text: ' bien', timestamp: [11, 14] },
      ],
      timeline,
    )
    expect(turns).toEqual([
      { start: 0, end: 6, speaker: 0, text: 'hola que tal' },
      { start: 11, end: 14, speaker: 1, text: 'bien' },
    ])
  })

  it('falls back to the nearest segment when nothing overlaps', () => {
    const turns = mergeSpeakers([{ text: 'x', timestamp: [30, 31] }], timeline)
    expect(turns[0].speaker).toBe(1)
  })

  it('tolerates a missing end timestamp', () => {
    const turns = mergeSpeakers([{ text: 'x', timestamp: [1, null] }], timeline)
    expect(turns[0].end).toBe(3)
  })

  it('handles an empty timeline', () => {
    expect(mergeSpeakers([{ text: 'x', timestamp: [0, 1] }], [])).toEqual([{ start: 0, end: 1, speaker: 0, text: 'x' }])
  })
})

describe('format', () => {
  const turns = [{ start: 75.5, end: 80.25, speaker: 1, text: 'hola' }]

  it('formats clock times', () => {
    expect(clock(75.5)).toBe('01:15')
    expect(clock(3725)).toBe('1:02:05')
  })

  it('names speakers, with custom names winning', () => {
    expect(speakerName(1, {})).toBe('Speaker 2')
    expect(speakerName(1, { 1: ' Ana ' })).toBe('Ana')
  })

  it('writes text and srt', () => {
    expect(toText(turns, { 1: 'Ana' })).toBe('[01:15] Ana: hola\n')
    expect(toSrt(turns)).toBe('1\n00:01:15,500 --> 00:01:20,250\nSpeaker 2: hola\n')
  })
})
