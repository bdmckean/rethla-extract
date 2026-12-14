import { Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { Extract } from './screens/Extract'
import { History } from './screens/History'
import { Privacy, Terms } from './screens/Legal'
import { Welcome } from './screens/Welcome'
import { AuthCallback, Login, ResetPassword } from './screens/auth'

/** Every route the platform contract requires (/auth/*, /terms, /privacy) plus the app's own screens. */
export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Welcome />} />
        <Route path="/extract" element={<Extract />} />
        <Route path="/history" element={<History />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/auth/login" element={<Login />} />
        <Route path="/auth/register" element={<Login />} />
        <Route path="/auth/callback" element={<AuthCallback />} />
        <Route path="/auth/reset-password" element={<ResetPassword />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
