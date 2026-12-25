import { isSupabaseConfigured, supabase } from "@/lib/supabase";

export function generateRoomCode(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export function getOrCreateTabClientId(): string {
  if (typeof window === "undefined") {
    return crypto.randomUUID();
  }
  const key = "lecturade:tab-client-id";
  try {
    const existing = window.sessionStorage.getItem(key);
    if (existing) return existing;
    const created = crypto.randomUUID();
    window.sessionStorage.setItem(key, created);
    return created;
  } catch {
    return crypto.randomUUID();
  }
}

export async function getAnonymousHostId(): Promise<string> {
  if (isSupabaseConfigured()) {
    try {
      const { data: userData } = await supabase.auth.getUser();
      if (userData.user?.id) {
        return userData.user.id;
      }
      const { data: anonData } = await supabase.auth.signInAnonymously();
      if (anonData.user?.id) {
        return anonData.user.id;
      }
    } catch {
      // Fall back to ephemeral UUID if Anonymous Auth is disabled on the project
    }
  }
  return crypto.randomUUID();
}
