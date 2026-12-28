import { supabase } from "@/integrations/supabase/client";

export interface DeviceStatus {
  limit: number;
  current: string | null;
  devices: { id: string; since: string }[];
  allowed: boolean;
  offlineUntil: string | null;
}

export async function deviceKey(userId: string) {
  const name = "classfy.device." + userId;
  const readOrCreate = () => {
    const current = localStorage.getItem(name);
    if (current) return current;
    const key = Array.from(crypto.getRandomValues(new Uint8Array(32)),
      byte => byte.toString(16).padStart(2, "0")).join("");
    localStorage.setItem(name, key);
    return key;
  };
  return navigator.locks ? navigator.locks.request(name, readOrCreate) : readOrCreate();
}

export async function devices(userId: string, register = false, remove?: string) {
  const { data, error } = await supabase.rpc("classfy_my_devices", {
    p_key: await deviceKey(userId), p_register: register, p_remove: remove,
  });
  if (error || !data) throw new Error("Não foi possível verificar seus dispositivos.");
  return data as unknown as DeviceStatus;
}
