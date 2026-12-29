/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_MIXWAVE_MODE?: string;
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  readonly VITE_TIKORA_PARENT_ORIGIN?: string;
}
