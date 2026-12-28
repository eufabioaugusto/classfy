import { previewEdge } from "./classfy-preview.ts";

const project = "jeqezibfollsvdknfebj";
const url = "https://" + project + ".supabase.co";
const origins = ["https://classfy.com.br", "https://www.classfy.com.br", "https://app.classfy.com.br"];
type Environment = (key: string) => string | undefined;

export function billingEnvironment(get: Environment, requestedOrigin?: string | null) {
  const live = get("CLASSFY_ENV") === "production";
  let origin: string;
  if (live) {
    if (get("SUPABASE_URL") !== url || get("CLASSFY_PREVIEW_PROJECT_ID") || get("CLASSFY_PREVIEW_ORIGIN")) {
      throw new Error("Invalid production project");
    }
    origin = requestedOrigin ?? origins[0];
    if (!origins.includes(origin)) throw new Error("Invalid production origin");
  } else {
    origin = previewEdge(get);
  }
  const secret = get("STRIPE_SECRET_KEY");
  if (!secret?.startsWith(live ? "sk_live_" : "sk_test_")) throw new Error("Invalid Stripe mode");
  return { live, origin, secret, sessionPrefix: live ? "cs_live_" : "cs_test_" };
}

export function validateProductionBuild(env: Record<string, string | undefined>) {
  if (env.VERCEL_ENV !== "production" || env.VITE_SUPABASE_PROJECT_ID !== project ||
      env.VITE_SUPABASE_URL !== url || !env.VITE_SUPABASE_PUBLISHABLE_KEY?.startsWith("sb_publishable_") ||
      env.VITE_CLASSFY_PREVIEW_ORIGIN || env.CLASSFY_PREVIEW_PROJECT_ID ||
      (env.VITE_CLASSFY_CREATORS_ORIGIN && env.VITE_CLASSFY_CREATORS_ORIGIN !== "https://sejacreator.classfy.com.br")) {
    throw new Error("Invalid Classfy production configuration");
  }
}
