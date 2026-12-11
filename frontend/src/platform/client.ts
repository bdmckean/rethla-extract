import type { PlatformClientConfig } from '@rethlasoft-platform/auth'

// A config, not a client: PlatformAuthProvider (main.tsx) builds the one client instance from it.
export const APP_ID = 'rethla_extract'

export const platformConfig: PlatformClientConfig = {
  supabaseUrl: import.meta.env.VITE_PLATFORM_SUPABASE_URL,
  supabaseAnonKey: import.meta.env.VITE_PLATFORM_SUPABASE_ANON_KEY,
  dataApiUrl: import.meta.env.VITE_PLATFORM_DATA_API_URL,
  dataSchema: import.meta.env.VITE_PLATFORM_DATA_SCHEMA || APP_ID,
}
