import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Engine } from '../engine/types'
import i18n from '../i18n'
import { LOCAL_KEY, readLocal } from '../history/records'
import { Extract } from './Extract'

vi.mock('@rethlasoft-platform/auth', () => ({
  usePlatformAuth: () => ({ session: null }),
  usePlatformCollection: () => ({ items: [], upsert: async () => {}, remove: async () => {}, loading: false }),
}))

const result = { turns: [{ start: 0, end: 3, speaker: 0, text: 'texto secreto' }], audioSeconds: 120, elapsedSeconds: 10, speakers: 1 }
const file = () => new File(['x'], 'entrevista.wav', { type: 'audio/wav' })

async function runWith(engine: Engine) {
  await i18n.changeLanguage('en')
  render(
    <MemoryRouter>
      <Extract engine={engine} />
    </MemoryRouter>,
  )
  await userEvent.upload(screen.getByLabelText('Audio file'), file())
  await userEvent.type(screen.getByLabelText('Folder label (optional)'), 'Interviews')
  await userEvent.click(screen.getByRole('button', { name: 'Start extraction' }))
}

beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('extract flow', () => {
  it('shows the transcript and saves metadata only to the browser history', async () => {
    await runWith({ checkSupport: async () => ({ ok: true as const }), run: async () => result })
    expect(await screen.findByText(/texto secreto/)).toBeTruthy()
    const [saved] = readLocal()
    expect(saved).toMatchObject({ fileName: 'entrevista.wav', folderLabel: 'Interviews', status: 'done', speakers: 1, durationSeconds: 120 })
    expect(localStorage.getItem(LOCAL_KEY)).not.toContain('texto secreto')
  })

  it('reports a failure and records it', async () => {
    await runWith({ checkSupport: async () => ({ ok: true as const }), run: async () => Promise.reject(new Error('out of memory')) })
    expect((await screen.findByRole('alert')).textContent).toContain('out of memory')
    await waitFor(() => expect(readLocal()[0]?.status).toBe('failed'))
  })

  it('disables the start button when the browser has no WebGPU', async () => {
    await i18n.changeLanguage('en')
    render(
      <MemoryRouter>
        <Extract engine={{ checkSupport: async () => ({ ok: false as const, reason: 'no-webgpu' as const }), run: async () => result }} />
      </MemoryRouter>,
    )
    expect((await screen.findByRole('alert')).textContent).toContain('WebGPU')
    expect((screen.getByRole('button', { name: 'Start extraction' }) as HTMLButtonElement).disabled).toBe(true)
  })
})
