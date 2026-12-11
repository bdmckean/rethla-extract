/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_PLATFORM_SUPABASE_URL: string
  readonly VITE_PLATFORM_SUPABASE_ANON_KEY: string
  readonly VITE_PLATFORM_DATA_API_URL: string
  readonly VITE_PLATFORM_DATA_SCHEMA?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
