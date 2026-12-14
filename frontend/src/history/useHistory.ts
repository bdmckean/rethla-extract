import { usePlatformAuth, usePlatformCollection } from '@rethlasoft-platform/auth'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  newestFirst,
  readLocal,
  recordsToUpload,
  UPLOADED_KEY_PREFIX,
  writeLocal,
  type HistoryRecord,
} from './records'

/**
 * One history interface, two stores. Signed out: `localStorage`. Signed in: the platform data API
 * (`rethla_extract.extractions`), with a one-time idempotent upload of the browser history at first sign-in.
 * The local copy is left in place, so signing out shows the same history the account started from.
 */
export function useHistory() {
  const { session } = usePlatformAuth()
  const cloud = usePlatformCollection<HistoryRecord>('extractions')
  const [local, setLocal] = useState<HistoryRecord[]>(() => readLocal())
  const userId = session?.user.id ?? null

  // One-time upload of the browser history, per user, once the account's own list has loaded.
  useEffect(() => {
    if (!userId || cloud.loading) return
    const flag = `${UPLOADED_KEY_PREFIX}${userId}`
    try {
      if (localStorage.getItem(flag)) return
    } catch {
      return
    }
    const pending = recordsToUpload(readLocal(), new Set(cloud.items.map((r) => r.id)))
    void (async () => {
      try {
        for (const record of pending) await cloud.upsert(record)
        localStorage.setItem(flag, new Date().toISOString())
      } catch {
        // leave the flag unset: the next load retries, and ids make the retry harmless
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, cloud.loading])

  const records = useMemo(() => newestFirst(userId ? cloud.items : local), [userId, cloud.items, local])

  const add = useCallback(
    async (record: HistoryRecord) => {
      if (userId) {
        await cloud.upsert(record)
      } else {
        setLocal((prev) => {
          const next = [...prev.filter((r) => r.id !== record.id), record]
          writeLocal(next)
          return next
        })
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [userId, cloud.upsert],
  )

  const clear = useCallback(async () => {
    if (userId) {
      for (const record of cloud.items) await cloud.remove(record.id)
    } else {
      setLocal([])
      writeLocal([])
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, cloud.items, cloud.remove])

  return { records, signedIn: userId !== null, loading: userId !== null && cloud.loading, add, clear }
}
