import { PlatformAuthForm, usePlatformAuth, type AuthFormMode, type AuthFormStrings } from '@rethlasoft-platform/auth'
import '@rethlasoft-platform/auth/styles.css'
import { useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { APP_ID } from '../platform/client'

const ROUTES: Record<AuthFormMode, string> = { signIn: '/auth/login', signUp: '/auth/register' }

/** /auth/login and /auth/register: the shared platform form, which handles log in, sign up and "forgot password". */
export function Login() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { session } = usePlatformAuth()
  const mode: AuthFormMode = pathname === ROUTES.signUp ? 'signUp' : 'signIn'

  const keys = {
    signInTab: 'signInTab', signUpTab: 'signUpTab', signInTitle: 'signInTitle', signUpTitle: 'signUpTitle',
    forgotTitle: 'forgotPasswordTitle', signInSubtitle: 'signInSubtitle', signUpSubtitle: 'signUpSubtitle',
    signUpTrust: 'signUpTrust', email: 'email', password: 'password', confirmPassword: 'confirmPassword',
    passwordHint: 'passwordHint', showPassword: 'showPassword', hidePassword: 'hidePassword',
    signInButton: 'signInButton', signUpButton: 'signUpButton', sendResetButton: 'sendResetButton',
    forgotLink: 'forgotPasswordLink', backToSignIn: 'backToSignIn', or: 'or', signInWithGoogle: 'signInWithGoogle',
    signUpWithGoogle: 'signUpWithGoogle', passwordMismatch: 'passwordMismatch', genericError: 'genericError',
  } as const
  const strings = {
    ...Object.fromEntries(Object.entries(keys).map(([k, v]) => [k, t(`auth.${v}`)])),
    // `{email}` is filled in by the form; i18next must leave it alone.
    signUpConfirmSent: t('auth.signUpConfirmSent'),
    resetSent: t('auth.resetSent'),
  } as unknown as AuthFormStrings

  if (session) return <Navigate to="/" replace />

  return (
    <section className="panel narrow auth-theme">
      <PlatformAuthForm
        app={APP_ID}
        strings={strings}
        mode={mode}
        onModeChange={(next) => void navigate(ROUTES[next], { replace: true })}
        onSignedIn={() => void navigate('/extract', { replace: true })}
        resetRedirectTo={`${window.location.origin}/auth/reset-password`}
      />
    </section>
  )
}

/** OAuth and email links land here; the SDK reads the session from the URL, then we move on. */
export function AuthCallback() {
  const { t } = useTranslation()
  const { loading } = usePlatformAuth()
  const navigate = useNavigate()
  useEffect(() => {
    if (!loading) void navigate('/extract', { replace: true })
  }, [loading, navigate])
  return (
    <section className="panel narrow">
      <p role="status">{t('auth.completingSignIn')}</p>
    </section>
  )
}

export function ResetPassword() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { session, loading, updatePassword } = usePlatformAuth()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (password !== confirm) return setError(t('auth.passwordMismatch'))
    setError(null)
    setBusy(true)
    try {
      await updatePassword(password)
      setDone(true)
      setTimeout(() => void navigate('/', { replace: true }), 2000)
    } catch (err) {
      setError(err instanceof Error ? err.message : t('auth.genericError'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="panel narrow">
      <h1>{t('auth.resetPasswordTitle')}</h1>
      {loading ? (
        <p role="status">{t('auth.completingSignIn')}</p>
      ) : done ? (
        <p role="status">{t('auth.passwordUpdated')}</p>
      ) : !session ? (
        <p className="warn">{t('auth.resetLinkInvalid')}</p>
      ) : (
        <form onSubmit={(e) => void submit(e)} className="fields">
          {error && (
            <p className="warn" role="alert">
              {error}
            </p>
          )}
          <label>
            <span>{t('auth.newPassword')}</span>
            <input type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          <label>
            <span>{t('auth.confirmPassword')}</span>
            <input type="password" required minLength={8} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </label>
          <button type="submit" className="primary" disabled={busy}>
            {t('auth.updatePasswordButton')}
          </button>
        </form>
      )}
    </section>
  )
}
