import { describe, expect, it } from 'vitest'
import { exportHistory, isRecord, LOCAL_KEY, newestFirst, readLocal, recordsToUpload, type HistoryRecord } from './records'

const rec = (id: string, createdAt: string): HistoryRecord => ({
  id,
  fileName: `${id}.wav`,
  folderLabel: '',
  language: 'es',
  status: 'done',
  durationSeconds: 60,
  speakers: 2,
  createdAt,
  notes: '',
})

describe('history records', () => {
  it('reads nothing from empty, corrupt or wrong-shaped storage', () => {
    expect(readLocal({ getItem: () => null })).toEqual([])
    expect(readLocal({ getItem: () => '{not json' })).toEqual([])
    expect(readLocal({ getItem: () => '{"a":1}' })).toEqual([])
  })

  it('keeps only valid records', () => {
    const stored = JSON.stringify([rec('a', '2026-01-01'), { id: 1 }])
    expect(readLocal({ getItem: (k) => (k === LOCAL_KEY ? stored : null) }).map((r) => r.id)).toEqual(['a'])
    expect(isRecord(null)).toBe(false)
  })

  it('sorts newest first', () => {
    expect(newestFirst([rec('a', '2026-01-01'), rec('b', '2026-02-01')]).map((r) => r.id)).toEqual(['b', 'a'])
  })

  it('uploads only what the account does not have yet', () => {
    const local = [rec('a', '1'), rec('b', '2')]
    expect(recordsToUpload(local, new Set(['a'])).map((r) => r.id)).toEqual(['b'])
  })

  it('exports metadata only', () => {
    const exported = JSON.parse(exportHistory([rec('a', '1')]))
    expect(exported.extractions[0]).not.toHaveProperty('text')
    expect(exported.app).toBe('rethla_extract')
  })
})
