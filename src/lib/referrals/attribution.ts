const CODE = /^[A-Za-z0-9_-]{3,50}$/;
export const REFERRAL_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
let volatileClaim: { code: string; expires: number } | null = null;
function readReferralClaim(now = Date.now()) {
  let code = volatileClaim?.code;
  let expires = volatileClaim?.expires;
  try { code = localStorage.getItem('referral_code') || code; expires = Number(localStorage.getItem('referral_expires')) || expires; } catch { /* Storage may be blocked. */ }
  if (!code || !CODE.test(code) || !expires || expires <= now || expires > now + REFERRAL_WINDOW_MS) return null;
  return { code, expires };
}
type ValidateReferral = (code: string) => Promise<boolean>;
let pending: Promise<unknown> = Promise.resolve();

// Serialize validation so a slower first click cannot lose to a later one.
export function resolveReferralClaim(validate: ValidateReferral, candidate?: string, clickedAt = Date.now()) {
  const task = pending.then(async () => {
    const existing = readReferralClaim();
    if (existing) {
      if (await validate(existing.code)) return existing;
      clearReferralClaim();
    }
    if (!candidate || !CODE.test(candidate) || candidate === existing?.code) return null;
    if (!await validate(candidate)) return null;
    const expires = clickedAt + REFERRAL_WINDOW_MS;
    if (expires <= Date.now() || expires > Date.now() + REFERRAL_WINDOW_MS) return null;
    const current = readReferralClaim();
    if (current) return current;
    volatileClaim = { code: candidate, expires };
    try {
      localStorage.setItem('referral_code', candidate);
      localStorage.setItem('referral_expires', String(expires));
    } catch { /* Keep this page usable without storage. */ }
    return volatileClaim;
  });
  pending = task.catch(() => undefined);
  return task;
}

export function captureReferral(url: string, validate: ValidateReferral, clickedAt = Date.now()) {
  const parsed = new URL(url);
  const code = parsed.searchParams.get('ref');
  if (code === null) return null;
  parsed.searchParams.delete('ref');
  return {
    cleanPath: parsed.pathname + parsed.search + parsed.hash,
    claim: resolveReferralClaim(validate, code, clickedAt),
  };
}
export function clearReferralClaim() {
  volatileClaim = null;
  try { localStorage.removeItem('referral_code'); localStorage.removeItem('referral_expires'); } catch { /* Best effort. */ }
}
export function referralOrigin() {
  if (import.meta.env.MODE === "preview") return import.meta.env.VITE_CLASSFY_PREVIEW_ORIGIN;
  return import.meta.env.MODE === "staging" ? "http://127.0.0.1:3218" : "https://classfy.com.br";
}
export function referralShareUrl(code: string) {
  if (!CODE.test(code)) return '';
  const origin = referralOrigin();
  return `${origin}/?ref=${encodeURIComponent(code)}`;
}
