import { PlatformAuthProvider } from '@rethlasoft-platform/auth'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './i18n'
import './index.css'
import { AppRoutes } from './AppRoutes'
import { platformConfig } from './platform/client'

// Without the platform values the SDK throws while building its client and the page stays blank. Say so instead.
const configured = Boolean(platformConfig.supabaseUrl && platformConfig.supabaseAnonKey)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {configured ? (
      <PlatformAuthProvider config={platformConfig}>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </PlatformAuthProvider>
    ) : (
      <main className="content">
        <section className="panel">
          <h1>Configuration missing</h1>
          <p>
            VITE_PLATFORM_SUPABASE_URL and VITE_PLATFORM_SUPABASE_ANON_KEY are not set. Copy <code>frontend/.env.example</code> to{' '}
            <code>frontend/.env</code>, fill them in, and restart the dev server. On the platform they come from <code>platform.app.json</code>.
          </p>
        </section>
      </main>
    )}
  </StrictMode>,
)
