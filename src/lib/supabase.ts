import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL ?? "";
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "";
const embedded = typeof window !== "undefined" && window.parent !== window;

export const supabase = url && publishableKey
  ? createClient(url, publishableKey, {
      auth: {
        persistSession: !embedded,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        storageKey: "mixwave-auth-v1"
      }
    })
  : null;

export const tikoraParentOrigin =
  import.meta.env.VITE_TIKORA_PARENT_ORIGIN || "https://tikora-frontend-v2-tgs5.onrender.com";
