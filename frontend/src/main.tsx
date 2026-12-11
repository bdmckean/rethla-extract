import { PlatformAuthProvider } from '@rethlasoft-platform/auth'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './i18n'
import './index.css'
import { AppRoutes } from './AppRoutes'
import { platformConfig } from './platform/client'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PlatformAuthProvider config={platformConfig}>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </PlatformAuthProvider>
  </StrictMode>,
)
