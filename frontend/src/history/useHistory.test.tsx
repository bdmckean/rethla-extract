import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LOCAL_KEY, UPLOADED_KEY_PREFIX, type HistoryRecord } from './records'
import { useHistory } from './useHistory'

const state = vi.hoisted(() => ({
  session: null as null | { user: { id: string } },
  items: [] as unknown[],
  upsert: vi.fn(async (r: unknown) => r),
  remove: vi.fn(async () => {}),
}))
vi.mock('@rethlasoft-platform/auth', () => ({
  usePlatformAuth: () => ({ session: state.session }),
  usePlatformCollection: () => ({ items: state.items, upsert: state.upsert, remove: state.remove, loading: false }),
}))

const rec = (id: string): HistoryRecord => ({
  id, fileName: `${id}.wav`, folderLabel: '', language: 'es', status: 'done', durationSeconds: 1, speakers: 1, createdAt: `2026-01-0${id.length}`, notes: '',
})

beforeEach(() => {
  localStorage.clear()
  state.session = null
  state.items = []
  state.upsert.mockClear()
  state.remove.mockClear()
})

describe('useHistory', () => {
  it('signed out: reads and writes the browser store', async () => {
    const { result } = renderHook(() => useHistory())
    await result.current.add(rec('a'))
    await waitFor(() => expect(result.current.records.map((r) => r.id)).toEqual(['a']))
    expect(JSON.parse(localStorage.getItem(LOCAL_KEY)!)).toHaveLength(1)
    expect(state.upsert).not.toHaveBeenCalled()
  })

  it('first sign-in uploads the browser history once, skipping what the account has', async () => {
    localStorage.setItem(LOCAL_KEY, JSON.stringify([rec('a'), rec('bb')]))
    state.session = { user: { id: 'u1' } }
    state.items = [rec('a')]
    renderHook(() => useHistory())
    await waitFor(() => expect(state.upsert).toHaveBeenCalledTimes(1))
    expect(state.upsert.mock.calls[0][0]).toMatchObject({ id: 'bb' })
    await waitFor(() => expect(localStorage.getItem(`${UPLOADED_KEY_PREFIX}u1`)).toBeTruthy())

    state.upsert.mockClear()
    renderHook(() => useHistory())
    await new Promise((r) => setTimeout(r, 20))
    expect(state.upsert).not.toHaveBeenCalled()
  })

  it('signed in: writes go to the account, and clear removes the account copies', async () => {
    state.session = { user: { id: 'u2' } }
    state.items = [rec('a'), rec('bb')]
    localStorage.setItem(`${UPLOADED_KEY_PREFIX}u2`, 'done')
    const { result } = renderHook(() => useHistory())
    await result.current.add(rec('ccc'))
    expect(state.upsert).toHaveBeenCalledWith(expect.objectContaining({ id: 'ccc' }))
    await result.current.clear()
    expect(state.remove).toHaveBeenCalledTimes(2)
  })
})
