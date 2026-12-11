import { useTranslation } from 'react-i18next'
import { SUPPORT_EMAIL } from '../components/Layout'
import { exportHistory } from '../history/records'
import { useHistory } from '../history/useHistory'

export function History() {
  const { t } = useTranslation()
  const { records, signedIn, loading, clear } = useHistory()

  function exportAll() {
    const url = URL.createObjectURL(new Blob([exportHistory(records)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'rethla-extract-history.json'
    a.click()
    URL.revokeObjectURL(url)
  }

  async function deleteAll() {
    if (window.confirm(t('history.confirmDeleteAll'))) await clear()
  }

  async function deleteAccount() {
    if (!window.confirm(t('history.confirmDeleteAccount'))) return
    await clear()
    // The platform has no self-service account deletion yet (see PLATFORM_V_INTEGRATION_CHECKLIST.md).
    window.location.href = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Delete my RethlaExtract account')}`
  }

  return (
    <section className="panel">
      <h1>{t('history.title')}</h1>
      <p className="muted">{signedIn ? t('history.cloud') : t('history.local')}</p>
      {loading ? null : records.length === 0 ? (
        <p>{t('history.empty')}</p>
      ) : (
        <ul className="history">
          {records.map((r) => (
            <li key={r.id}>
              <strong>{r.fileName}</strong>
              {r.folderLabel ? <span className="muted"> · {r.folderLabel}</span> : null}
              <div className="muted">
                {new Date(r.createdAt).toLocaleString()} · {r.language} · {t(`history.status.${r.status}`)}
                {r.speakers != null ? ` · ${t('history.speakers', { count: r.speakers })}` : ''}
                {r.durationSeconds != null ? ` · ${t('history.minutes', { count: Math.round(r.durationSeconds / 60) })}` : ''}
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="row">
        <button type="button" onClick={exportAll}>
          {t('history.export')}
        </button>
        <button type="button" onClick={() => void deleteAll()}>
          {t('history.deleteAll')}
        </button>
        {signedIn && (
          <button type="button" className="danger" onClick={() => void deleteAccount()}>
            {t('history.deleteAccount')}
          </button>
        )}
      </div>
    </section>
  )
}
