import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.2";
import { previewEdge } from "../_shared/classfy-preview.ts";
import { billingPrice } from "../_shared/classfy-billing.ts";

const commonHeaders = {
  "Vary": "Origin",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Content-Type": "application/json",
};

Deno.serve(async request => {
  let origin: string;
  try { origin = previewEdge(name => Deno.env.get(name)); }
  catch { return new Response(null, { status: 503 }); }
  if (request.headers.get("Origin") !== origin) return new Response(null, { status: 403 });
  const headers = { ...commonHeaders, "Access-Control-Allow-Origin": origin };
  if (request.method === "OPTIONS") return new Response(null, { headers });
  if (request.method !== "POST") return new Response(null, { status: 405, headers });
  const secret = Deno.env.get("STRIPE_SECRET_KEY");
  if (!secret?.startsWith("sk_test_")) return new Response(null, { status: 503, headers });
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
    if (price.livemode || !price.active || price.currency !== "brl" || price.unit_amount !== offer.cents ||
        price.recurring?.interval !== offer.interval || price.recurring.interval_count !== 1) {
      return new Response(null, { status: 409, headers });
    }
    const { data: current, error: currentError } = await db.from("classfy_memberships").select("subscription_id")
      .eq("subscriber_id", user.id).is("superseded_at", null).gt("paid_until", new Date().toISOString()).maybeSingle();
    if (currentError || current) return new Response(null, { status: 409, headers });
    const metadata = { classfy_checkout_id: quote.id, user_id: user.id };
    const callback = Deno.env.get("SUPABASE_URL") + "/functions/v1/classfy-checkout-return";
    const session = await stripe.checkout.sessions.create({
      mode: "subscription", line_items: [{ price: price.id, quantity: 1 }],
      metadata, subscription_data: { metadata },
      success_url: callback + "?checkout=returned",
      cancel_url: callback + "?checkout=canceled",
    }, { idempotencyKey: "classfy-checkout-" + quote.id });
    if (session.livemode || !session.url || !session.id.startsWith("cs_test_")) {
      return new Response(null, { status: 409, headers });
    }
    return Response.json({ url: session.url }, { headers });
  } catch {
    return Response.json({ error: "Checkout indisponível." }, { status: 409, headers });
  }
});
