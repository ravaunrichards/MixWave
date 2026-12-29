import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";

export type MixWaveSkin = "obsidian" | "cobalt" | "violet" | "amber" | "rose";

export const MIXWAVE_SKINS: { id: MixWaveSkin; label: string; description: string }[] = [
  { id: "obsidian", label: "Obsidian", description: "Original graphite with electric lime." },
  { id: "cobalt", label: "Cobalt", description: "Deep navy with a vivid blue accent." },
  { id: "violet", label: "Violet", description: "Dark studio surfaces with a violet accent." },
  { id: "amber", label: "Amber", description: "Warm charcoal with an amber accent." },
  { id: "rose", label: "Rose", description: "Dark plum with a rose accent." },
];

const STORAGE_KEY = "mixwave-skin-v1";

export function isMixWaveSkin(value: unknown): value is MixWaveSkin {
  return MIXWAVE_SKINS.some(skin => skin.id === value);
}

export function useMixWaveSkin(supabase?: SupabaseClient | null, userId?: string) {
  const [skin, setSkin] = useState<MixWaveSkin>("obsidian");
  const identityKey = userId ? `user:${userId}` : "local";
  const [loadedKey, setLoadedKey] = useState("");
  const [syncStatus, setSyncStatus] = useState<"local" | "syncing" | "synced" | "error">("local");

  useEffect(() => {
    let active = true;
    const load = async () => {
      let selected: MixWaveSkin = "obsidian";
      try {
        const local = localStorage.getItem(STORAGE_KEY);
        if (isMixWaveSkin(local)) selected = local;
      } catch { /* local storage can be unavailable in private browsing */ }
      if (supabase && userId) {
        try {
          const { data: { user } } = await supabase.auth.getUser();
          const saved = user?.id === userId ? user.user_metadata?.mixwave_skin : null;
          if (isMixWaveSkin(saved)) selected = saved;
        } catch { /* retain the local preference if account metadata is unavailable */ }
      }
      if (active) {
        setSkin(selected);
        setLoadedKey(identityKey);
      }
    };
    void load();
    return () => { active = false; };
  }, [supabase, userId, identityKey]);

  useEffect(() => {
    if (loadedKey !== identityKey) return;
    try { localStorage.setItem(STORAGE_KEY, skin); } catch { /* account sync may still persist the selection */ }
    if (supabase && userId) {
      setSyncStatus("syncing");
      void supabase.auth.updateUser({ data: { mixwave_skin: skin } }).then(({ error }) => {
        setSyncStatus(error ? "error" : "synced");
      }).catch(() => setSyncStatus("error"));
    } else {
      setSyncStatus("local");
    }
  }, [skin, loadedKey, identityKey, supabase, userId]);

  return { skin, setSkin, loaded: loadedKey === identityKey, syncStatus };
}
