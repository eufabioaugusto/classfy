import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.2";
import { billingEnvironment } from "../_shared/classfy-release.ts";
import { billingPrice } from "../_shared/classfy-billing.ts";

const commonHeaders = {
  "Vary": "Origin",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Content-Type": "application/json",
};

Deno.serve(async request => {
  let config: ReturnType<typeof billingEnvironment>;
  try { config = billingEnvironment(name => Deno.env.get(name), request.headers.get("Origin")); }
  catch { return new Response(null, { status: 503 }); }
  const { origin, live } = config;
  if (request.headers.get("Origin") !== origin) return new Response(null, { status: 403 });
  const headers = { ...commonHeaders, "Access-Control-Allow-Origin": origin };
  if (request.method === "OPTIONS") return new Response(null, { headers });
  if (request.method !== "POST") return new Response(null, { status: 405, headers });
  if (live && Deno.env.get("CLASSFY_CHECKOUT_ENABLED") !== "true") return new Response(null, { status: 503, headers });
  const { secret } = config;
  try {
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false },
    });
    const token = request.headers.get("Authorization")?.replace(/^Bearer /, "");
    if (!token) return new Response(null, { status: 401, headers });
    const { data: { user } } = await db.auth.getUser(token);
    if (!user) return new Response(null, { status: 401, headers });
    const { checkoutId } = await request.json();
    const { data: quote, error } = await db.from("classfy_checkouts").select("*")
      .eq("subscriber_id", user.id).eq("id", checkoutId).single();
    if (error || !quote || quote.installments !== 1) return new Response(null, { status: 409, headers });
    const offer = billingPrice(quote);
    const priceId = Deno.env.get(offer.stripeKey);
    if (!priceId) return new Response(null, { status: 503, headers });
    const stripe = new Stripe(secret, { apiVersion: "2025-08-27.basil" });
    const price = await stripe.prices.retrieve(priceId);
    if (price.livemode !== live || !price.active || price.currency !== "brl" || price.unit_amount !== offer.cents ||
        price.recurring?.interval !== offer.interval || price.recurring.interval_count !== 1) {
      return new Response(null, { status: 409, headers });
    }
    const { data: current, error: currentError } = await db.from("classfy_memberships").select("subscription_id")
      .eq("subscriber_id", user.id).is("superseded_at", null).gt("paid_until", new Date().toISOString()).maybeSingle();
    if (currentError || current) return new Response(null, { status: 409, headers });
    if (live) {
      const { data: profile, error: profileError } = await db.from("profiles")
        .select("plan,plan_expires_at").eq("id", user.id).single();
      if (profileError || !profile || (profile.plan !== "free" &&
          (!profile.plan_expires_at || Date.parse(profile.plan_expires_at) > Date.now()))) {
        return new Response(null, { status: 409, headers });
      }
    }
    const metadata = { classfy_checkout_id: quote.id, user_id: user.id };
    const callback = live ? origin + "/planos" : Deno.env.get("SUPABASE_URL") + "/functions/v1/classfy-checkout-return";
    const session = await stripe.checkout.sessions.create({
      mode: "subscription", line_items: [{ price: price.id, quantity: 1 }],
      metadata, subscription_data: { metadata },
      success_url: callback + "?checkout=returned",
      cancel_url: callback + "?checkout=canceled",
    }, { idempotencyKey: "classfy-checkout-" + quote.id });
    if (session.livemode !== live || !session.url || !session.id.startsWith(config.sessionPrefix)) {
      return new Response(null, { status: 409, headers });
    }
    return Response.json({ url: session.url }, { headers });
  } catch {
    return Response.json({ error: "Checkout indisponível." }, { status: 409, headers });
  }
});
