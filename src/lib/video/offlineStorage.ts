export interface License {
  id: string;
  userId: string;
  deviceId: string;
  assetId: string;
  title: string;
  created: number;
  until: number;
  key: CryptoKey;
  project: string;
  publicKey: string;
  duration?: number;
  bytes: number;
  parts: number;
  poster?: string;
  kind?: "aula" | "curso" | "podcast" | "short" | "live";
  creator?: string;
}

const storagePath = "/offline/storage.js";
export const storage = () => import(/* @vite-ignore */ storagePath) as Promise<{
  licenses: { (): Promise<License[]>; (action: "put", value: License): Promise<void> };
  remove: (id: string) => Promise<void>;
  clearDownloads: () => Promise<void>;
  valid: (license?: License) => boolean;
}>;

export async function authorized(license: License) {
  if (!(await storage()).valid(license)) return false;
  const host = new URL(license.project);
  if (!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(host.origin)) return false;
  const session = JSON.parse(localStorage.getItem("sb-" + host.hostname.split(".")[0] + "-auth-token") || "null");
  const key = localStorage.getItem("classfy.device." + license.userId);
  if (session?.user?.id !== license.userId || !session.access_token || !key) return false;
  if (!navigator.onLine) return true;
  let response;
  try {
    response = await fetch(host.origin + "/rest/v1/rpc/classfy_my_devices", {
      method: "POST", cache: "no-store",
      headers: { "Content-Type": "application/json", apikey: license.publicKey,
        Authorization: "Bearer " + session.access_token },
      body: JSON.stringify({ p_key: key }),
    });
  } catch {
    return true;
  }
  if (!response.ok) return false;
  const status = await response.json();
  return status.current === license.deviceId && Date.parse(status.offlineUntil) >= license.until;
}
