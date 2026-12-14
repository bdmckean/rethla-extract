// What the history stores. Metadata only: never audio, never transcript text (see docs/first-deploy-plan.md
// and the platform data-api contract). The same shape lives in `localStorage` (no account) and in
// `rethla_extract.extractions` (signed in).

export type HistoryRecord = {
  id: string
  fileName: string
  /** Free text the user types, because a browser cannot see the real folder. */
  folderLabel: string
  language: string
  status: 'done' | 'failed'
  durationSeconds: number | null
  speakers: number | null
  createdAt: string
  notes: string
  [key: string]: unknown
}

export const LOCAL_KEY = 'rethla_extract_history_v1'
export const UPLOADED_KEY_PREFIX = 'rethla_extract_uploaded:'

export function newRecordId(): string {
  return `extraction-${crypto.randomUUID()}`
}

export function readLocal(storage: Pick<Storage, 'getItem'> = localStorage): HistoryRecord[] {
  try {
    const raw = storage.getItem(LOCAL_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter(isRecord) : []
  } catch {
    return []
  }
}

export function writeLocal(records: HistoryRecord[], storage: Pick<Storage, 'setItem'> = localStorage): void {
  try {
    storage.setItem(LOCAL_KEY, JSON.stringify(records))
  } catch {
    // storage full or blocked: the in-memory list still works for this session
  }
}

export function isRecord(value: unknown): value is HistoryRecord {
  if (!value || typeof value !== 'object') return false
  const v = value as Record<string, unknown>
  return typeof v.id === 'string' && typeof v.fileName === 'string' && typeof v.createdAt === 'string'
}

export function newestFirst(records: HistoryRecord[]): HistoryRecord[] {
  return [...records].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

/**
 * Which local records still need uploading at first sign-in. Ids are client-generated, so uploading twice
 * is harmless, but skipping what the account already has avoids needless writes.
 */
export function recordsToUpload(local: HistoryRecord[], cloudIds: Set<string>): HistoryRecord[] {
  return local.filter((r) => !cloudIds.has(r.id))
}

export function exportHistory(records: HistoryRecord[]): string {
  return JSON.stringify({ app: 'rethla_extract', exportedAt: new Date().toISOString(), extractions: records }, null, 2)
}
