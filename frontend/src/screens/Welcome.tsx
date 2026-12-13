import { usePlatformAuth } from '@rethlasoft-platform/auth'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { SupportNotice } from '../components/SupportNotice'
import { browserEngine } from '../engine/browserEngine'
import { useEngineSupport } from '../engine/useEngineSupport'

export function Welcome() {
  const { t } = useTranslation()
  const { session } = usePlatformAuth()
  const support = useEngineSupport(browserEngine)
  const list = (keys: string[]) => (
    <ul>
      {keys.map((k) => (
        <li key={k}>{t(k)}</li>
      ))}
    </ul>
  )
  return (
    <>
      <section className="panel hero">
        <h1>{t('welcome.heroTitle')}</h1>
        <p className="lead">{t('welcome.heroLead')}</p>
        <Link to="/extract" className="cta">
          {session ? t('welcome.openApp') : t('welcome.continueLocal')}
        </Link>
      </section>
      <section className="panel">
        <h2>{t('welcome.howTitle')}</h2>
        <ol>
          {['how1', 'how2', 'how3'].map((k) => (
            <li key={k}>{t(`welcome.${k}`)}</li>
          ))}
        </ol>
      </section>
      <section className="panel">
        <h2>{t('welcome.privacyTitle')}</h2>
        <p>{t('welcome.privacyP1')}</p>
        <p>{t('welcome.privacyP2')}</p>
      </section>
      <section className="panel">
        <h2>{t('welcome.reqTitle')}</h2>
        {list(['welcome.req1', 'welcome.req2', 'welcome.req3', 'welcome.req4', 'welcome.req5', 'welcome.req6'])}
        <SupportNotice support={support} showOk />
      </section>
    </>
  )
}
