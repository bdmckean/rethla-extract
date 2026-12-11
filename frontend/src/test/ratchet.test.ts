// Removal ratchet: a capability is never deleted. Compared with the base branch (default `main`), every
// capability id there must still be listed, or be in `retired` with an id, a date and a reason of 10+ characters.
import { execFileSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import capabilities from '../../capabilities.json'

type Inventory = { capabilities: { id: string }[]; retired: { id: string; date: string; reason: string }[] }

function baseInventory(): Inventory | null {
  const ref = process.env.RATCHET_BASE_REF ?? 'main'
  try {
    const out = execFileSync('git', ['show', `${ref}:frontend/capabilities.json`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
    return JSON.parse(out) as Inventory
  } catch {
    return null // no base ref, or the file is new on this branch
  }
}

describe('capability removal ratchet', () => {
  it('retired entries carry an id, an ISO date and a reason of 10+ characters', () => {
    for (const r of capabilities.retired as Inventory['retired']) {
      expect(r.id).toBeTruthy()
      expect(r.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect((r.reason ?? '').length).toBeGreaterThanOrEqual(10)
    }
  })

  it('no capability present on the base branch has vanished', () => {
    const base = baseInventory()
    if (!base) return
    const now = new Set([...capabilities.capabilities.map((c) => c.id), ...(capabilities.retired as Inventory['retired']).map((r) => r.id)])
    const lost = [...base.capabilities.map((c) => c.id), ...base.retired.map((r) => r.id)].filter((id) => !now.has(id))
    expect(lost, `capabilities removed without retiring them: ${lost.join(', ')}`).toEqual([])
  })
})
