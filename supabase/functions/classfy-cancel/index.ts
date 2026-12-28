import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.2";
import { billingEnvironment } from "../_shared/classfy-release.ts";

Deno.serve(async request => {
  let config: ReturnType<typeof billingEnvironment>;
  try { config = billingEnvironment(name => Deno.env.get(name), request.headers.get("Origin")); }
  catch { return new Response(null, { status: 503 }); }
  const { origin, live } = config;
  if (request.headers.get("Origin") !== origin) return new Response(null, { status: 403 });
  const headers = { "Access-Control-Allow-Origin": origin, "Vary": "Origin",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info" };
  if (request.method === "OPTIONS") return new Response(null, { headers });
  const key = config.secret;
  if (request.method !== "POST") return new Response(null, { headers, status: 503 });
  try {
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } });
    const token = request.headers.get("Authorization")?.match(/^Bearer (.+)$/)?.[1];
    if (!token) return new Response(null, { status: 401, headers });
    const { data: { user } } = await db.auth.getUser(token);
    if (!user) return new Response(null, { status: 401, headers });
    const { data: membership, error } = await db.from("classfy_memberships").select("subscription_id,checkout_id")
      .eq("subscriber_id", user.id).is("superseded_at", null).gt("paid_until", new Date().toISOString()).single();
    if (error || !membership) return new Response(null, { status: 409, headers });
    const stripe = new Stripe(key, { apiVersion: "2025-08-27.basil" });
    const subscription = await stripe.subscriptions.retrieve(membership.subscription_id);
    if (subscription.livemode !== live || subscription.metadata.user_id !== user.id ||
        subscription.metadata.classfy_checkout_id !== membership.checkout_id) {
      return new Response(null, { status: 403, headers });
    }
    if (!subscription.cancel_at_period_end) {
      const updated = await stripe.subscriptions.update(subscription.id, { cancel_at_period_end: true },
        { idempotencyKey: "classfy-cancel-" + subscription.id });
      if (!updated.cancel_at_period_end) throw Error("Cancellation not confirmed");
    }
    const result = await db.rpc("classfy_cancel", { p_subscription: subscription.id, p_subscriber: user.id });
    if (result.error) throw Error("Cancellation pending");
    return Response.json({ paid_until: result.data }, { headers });
  } catch {
    return new Response(null, { status: 409, headers });
  }
});
