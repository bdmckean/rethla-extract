import { useTranslation } from 'react-i18next'
import type { Support } from '../engine/types'

/** Tells the user, in plain words, whether this browser can run the extraction and what to do if it cannot. */
export function SupportNotice({ support, showOk = false }: { support: Support | 'checking'; showOk?: boolean }) {
  const { t } = useTranslation()
  if (support === 'checking') return <p className="muted" role="status">{t('support.checking')}</p>
  if (support.ok) return showOk ? <p className="ok" role="status">{t('support.ok')}</p> : null
  return (
    <p className="warn" role="alert">
      {support.reason === 'no-webgpu' ? t('support.noWebgpu') : t('support.noAdapter')} {t('support.noFallback')}
    </p>
  )
}
