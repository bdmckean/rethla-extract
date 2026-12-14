import { usePlatformAuth } from '@rethlasoft-platform/auth'
import { useTranslation } from 'react-i18next'
import { Link, Outlet } from 'react-router-dom'

export const SUPPORT_EMAIL = 'support@rethlasoftlabs.com'

/** Header (home, history, log in / create account / sign out, language) and footer (terms, privacy, contact) on every screen. */
export function Layout() {
  const { t, i18n } = useTranslation()
  const { session, signOut } = usePlatformAuth()
  const other = i18n.resolvedLanguage === 'es' ? 'en' : 'es'

  return (
    <div className="page">
      <header className="bar">
        <nav className="bar-nav" aria-label="Main">
          <Link to="/" className="brand">
            {t('nav.home')}
          </Link>
          <Link to="/history">{t('nav.history')}</Link>
        </nav>
        <div className="bar-actions">
          {session ? (
            <button type="button" onClick={() => void signOut()}>
              {t('nav.signOut')}
            </button>
          ) : (
            <>
              <Link to="/auth/login">{t('nav.logIn')}</Link>
              <Link to="/auth/register" className="primary-link">
                {t('nav.signUp')}
              </Link>
            </>
          )}
          <button type="button" className="quiet" lang={other} onClick={() => void i18n.changeLanguage(other)}>
            {t('nav.switchLanguage')}
          </button>
        </div>
      </header>
      <main className="content">
        <Outlet />
      </main>
      <footer className="bar foot">
        <nav className="bar-nav" aria-label="Legal">
          <Link to="/terms">{t('footer.terms')}</Link>
          <Link to="/privacy">{t('footer.privacy')}</Link>
          <a href={`mailto:${SUPPORT_EMAIL}`}>{t('footer.contact')}</a>
        </nav>
      </footer>
    </div>
  )
}
