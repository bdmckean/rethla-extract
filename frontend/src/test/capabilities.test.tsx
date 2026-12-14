// Capability inventory check: every control listed in capabilities.json must be on its screen, in every
// state and every shipped language, and a snapshot of every interactive element per screen/state makes a
// new or renamed control show up as a reviewed diff. Written BEFORE the screens (Phase 2); fails until
// Phase 1 builds `src/AppRoutes.tsx`.
import { cleanup, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  expectControls,
  interactiveInventory,
  resolveControl,
  type RawControl,
} from '@rethlasoft-platform/auth/testing'
import capabilities from '../../capabilities.json'
import en from '../i18n/locales/en.json'
import es from '../i18n/locales/es.json'
import i18n from '../i18n'
import { AppRoutes } from '../AppRoutes'
import { ExtractResult } from '../screens/ExtractResult'

type State = 'signedOut' | 'signedIn'
type Lang = 'en' | 'es'

const auth = vi.hoisted(() => ({ session: null as null | { user: { id: string; email: string } } }))
vi.mock('@rethlasoft-platform/auth', () => ({
  usePlatformAuth: () => ({ session: auth.session, user: auth.session?.user ?? null, signOut: () => {} }),
  usePlatformCollection: () => ({ items: [], upsert: async () => {}, remove: async () => {}, loading: false }),
  PlatformAuthProvider: ({ children }: { children: unknown }) => children,
  PlatformAuthForm: () => null,
}))

const LOCALES = { en, es } as const

// The SDK looks names up by flat dotted key ("nav.logIn"); the locale files are nested.
function flatten(node: object, prefix = ''): Record<string, string> {
  return Object.entries(node).reduce<Record<string, string>>((out, [k, v]) => {
    const key = prefix ? `${prefix}.${k}` : k
    return typeof v === 'string' ? { ...out, [key]: v } : { ...out, ...flatten(v as object, key) }
  }, {})
}

async function renderScreen(path: string, state: State, lng: Lang) {
  auth.session = state === 'signedIn' ? { user: { id: 'u1', email: 'me@example.com' } } : null
  await i18n.changeLanguage(lng)
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  )
}

afterEach(cleanup)

// Screens with a route are rendered through AppRoutes; component-only screens (the result view) are rendered directly below.
const screens = Object.entries(capabilities.screens).filter(([, v]) => 'path' in v) as [string, { path: string; states: State[] }][]

describe('capabilities.json is well formed', () => {
  it('has unique ids', () => {
    const ids = capabilities.capabilities.map((c) => c.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('only refers to listed screens and states', () => {
    for (const cap of capabilities.capabilities) {
      for (const w of cap.where) {
        const screen = capabilities.screens[w.screen as keyof typeof capabilities.screens]
        expect(screen, `${cap.id}: unknown screen ${w.screen}`).toBeDefined()
        expect(screen.states as string[], `${cap.id}: ${w.screen} has no state ${w.state}`).toContain(w.state)
      }
    }
  })

  it('every language ships the same string keys', () => {
    expect(Object.keys(flatten(es)).sort()).toEqual(Object.keys(flatten(en)).sort())
  })

  it('every nameKey exists in every language', () => {
    for (const lng of capabilities.languages as Lang[]) {
      const strings = flatten(LOCALES[lng])
      for (const cap of capabilities.capabilities) {
        for (const w of cap.where) {
          const key = (w.control as RawControl).nameKey
          if (key) expect(strings[key], `${cap.id} (${lng}): missing ${key}`).toBeTypeOf('string')
        }
      }
    }
  })

  it('the welcome screen is an entry screen: log in and sign up are both listed for it', () => {
    const onWelcomeSignedOut = (id: string) =>
      capabilities.capabilities.find((c) => c.id === id)?.where.some((w) => w.screen === 'welcome' && w.state === 'signedOut')
    expect(onWelcomeSignedOut('nav.log-in')).toBe(true)
    expect(onWelcomeSignedOut('nav.sign-up')).toBe(true)
  })
})

describe('every listed capability is reachable', () => {
  for (const lng of capabilities.languages as Lang[]) {
    for (const [screen, { path, states }] of screens) {
      for (const state of states) {
        it(`${screen} (${state}, ${lng})`, async () => {
          const { container } = await renderScreen(path, state, lng)
          const strings = flatten(LOCALES[lng])
          const controls = capabilities.capabilities
            .flatMap((c) => c.where.filter((w) => w.screen === screen && w.state === state))
            .map((w) => resolveControl(w.control as RawControl, strings))
          expect(controls.length).toBeGreaterThan(0)
          expectControls(container, controls, `${screen} (${state}, ${lng})`)
        })
      }
    }
  }
})

describe('interactive elements per screen and state (snapshot)', () => {
  for (const [screen, { path, states }] of screens) {
    for (const state of states) {
      it(`${screen} (${state}, en)`, async () => {
        const { container } = await renderScreen(path, state, 'en')
        expect(interactiveInventory(container)).toMatchSnapshot()
      })
    }
  }
})

describe('extract result view (component screen)', () => {
  const result = {
    turns: [
      { start: 0, end: 4, speaker: 0, text: 'hola' },
      { start: 5, end: 9, speaker: 1, text: 'buenas' },
    ],
    audioSeconds: 60,
    elapsedSeconds: 30,
    speakers: 2,
  }
  for (const lng of capabilities.languages as Lang[]) {
    it(`every listed capability is reachable (done, ${lng})`, async () => {
      await i18n.changeLanguage(lng)
      const { container } = render(<ExtractResult result={result} fileName="a.wav" />)
      const strings = flatten(LOCALES[lng])
      const controls = capabilities.capabilities
        .flatMap((c) => c.where.filter((w) => w.screen === 'extract-result' && w.state === 'done'))
        .map((w) => resolveControl(w.control as RawControl, strings))
      expect(controls.length).toBeGreaterThan(0)
      expectControls(container, controls, `extract result (done, ${lng})`)
    })
  }

  it('interactive elements (snapshot)', async () => {
    await i18n.changeLanguage('en')
    const { container } = render(<ExtractResult result={result} fileName="a.wav" />)
    expect(interactiveInventory(container)).toMatchSnapshot()
  })
})
