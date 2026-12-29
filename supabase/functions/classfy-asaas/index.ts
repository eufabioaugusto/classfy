import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.2";
import { previewEdge } from "../_shared/classfy-preview.ts";
import { billingPrice, type Checkout } from "../_shared/classfy-billing.ts";

const project = "rnvhjiokccewxusgdqok";
const base = "https://api-sandbox.asaas.com/v3";
const env = (key: string) => Deno.env.get(key);
const methods = ["PAYMENT_CONFIRMED", "PAYMENT_RECEIVED", "PAYMENT_PARTIALLY_REFUNDED", "PAYMENT_REFUNDED"];
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const cents = (value: number) => Math.round(value * 100);
type Payment = {
  id: string; deleted?: boolean; checkoutSession?: string; subscription?: string; installment?: string;
  billingType: string; status: string; value: number; netValue: number;
  paymentDate?: string; confirmedDate?: string; dueDate: string; customer: string;
  refunds?: { status: string; value: number }[];
};
type Order = { checkout_id: string; session_id: string; subscription_ref?: string };

async function asaas(path: string, data?: object, method = data ? "POST" : "GET") {
  const response = await fetch(base + path, {
    method, redirect: "error", signal: AbortSignal.timeout(12000),
    headers: { "Content-Type": "application/json", "User-Agent": "Classfy-Preview/1.0", access_token: env("ASAAS_SANDBOX_KEY")! },
    body: data ? JSON.stringify(data) : undefined,
  });
  if (!response.ok) throw new Error("asaas_" + response.status);
  return response.json();
}

function authorized(header: string | null) {
  const secret = env("ASAAS_WEBHOOK_TOKEN");
  if (!secret || !header || secret.length !== header.length) return false;
  let difference = 0;
  for (let i = 0; i < secret.length; i++) difference |= secret.charCodeAt(i) ^ header.charCodeAt(i);
  return difference === 0;
}

function checkoutBody(quote: Checkout, origin: string) {
  const annual = quote.period === "annual";
  const names = { standard: "Standard", fundador: "Standard", plus: "Pro", premium: "Premium" };
  const callback = origin + "/planos?checkout=";
  return {
    externalReference: quote.id, minutesToExpire: 30,
    billingTypes: annual ? ["CREDIT_CARD", "PIX"] : ["CREDIT_CARD"],
    chargeTypes: annual ? ["DETACHED", "INSTALLMENT"] : ["RECURRENT"],
    ...(annual ? { installment: { maxInstallmentCount: 10 } } :
      { subscription: { cycle: "MONTHLY", nextDueDate: new Date().toISOString().slice(0, 10) } }),
    items: [{ name: "Classfy " + names[quote.plan] + (annual ? " anual" : " mensal"), quantity: 1, value: quote.price_cents / 100 }],
    callback: { successUrl: callback + "returned", cancelUrl: callback + "canceled", expiredUrl: callback + "canceled" },
  };
}

function database() {
  return createClient(env("SUPABASE_URL")!, env("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
}

async function reconcile(db: ReturnType<typeof database>, id: string) {
  if (!/^pay_[a-zA-Z0-9_-]+$/.test(id)) throw new Error("invalid_payment");
  const payment: Payment = await asaas("/payments/" + id);
  const lookup = db.from("classfy_asaas_orders").select("*");
  if (!payment.checkoutSession && !payment.subscription) return;
  const { data, error } = await (payment.checkoutSession
    ? lookup.eq("session_id", payment.checkoutSession)
    : lookup.eq("subscription_ref", payment.subscription!)).maybeSingle();
  if (error) throw error;
  if (!data) return;
  if (payment.id !== id || payment.deleted) throw new Error("invalid_payment");
  const order = data as Order;
  const { data: quote, error: quoteError } = await db.from("classfy_checkouts").select("*").eq("id", order.checkout_id).single();
  if (quoteError || !quote) throw new Error("missing_quote");
  billingPrice(quote);
  const annual = quote.period === "annual";
  if (annual ? payment.subscription || !["PIX", "CREDIT_CARD"].includes(payment.billingType)
    : !payment.subscription || payment.installment || payment.billingType !== "CREDIT_CARD") throw new Error("wrong_method");
  const group: Payment[] = payment.installment
    ? (await asaas("/installments/" + encodeURIComponent(payment.installment) + "/payments?limit=20")).data : [payment];
  if (!group.length || group.length > 10 || !group.some(p => p.id === id) ||
      group.some(p => p.customer !== payment.customer || p.installment !== payment.installment ||
        p.billingType !== payment.billingType || (p.checkoutSession && p.checkoutSession !== order.session_id))) {
    throw new Error("installment_mismatch");
  }
  if (group.some(p => !["CONFIRMED", "RECEIVED", "REFUNDED", "PARTIALLY_REFUNDED"].includes(p.status))) {
    throw new Error("awaiting_settlement");
  }
  const gross = group.reduce((sum, p) => sum + cents(p.value), 0);
  const net = group.reduce((sum, p) => sum + cents(p.netValue), 0);
  const refunded = group.reduce((sum, p) => sum + (p.status === "REFUNDED" ? cents(p.value) :
    (p.refunds ?? []).filter(r => r.status === "DONE").reduce((n, r) => n + cents(r.value), 0)), 0);
  if (gross !== quote.price_cents || !Number.isSafeInteger(refunded)) throw new Error("amount_mismatch");
  const date = payment.confirmedDate || payment.paymentDate;
  if (!date) throw new Error("missing_paid_date");
  // Sandbox renewals may be paid ahead of their billing date. Preserve the cycle anchor.
  const cycleDate = !annual && payment.dueDate > date ? payment.dueDate : date;
  const paid = new Date(Math.max(Date.parse(quote.created_at), Date.parse(cycleDate + "T12:00:00-03:00")));
  const { error: posting } = await db.rpc("classfy_asaas_post", {
    p_session: order.session_id, p_subscription: annual ? order.session_id : payment.subscription,
    p_charge: payment.installment || id, p_paid: paid.toISOString(), p_gross: gross, p_net: net, p_refunded: refunded,
  });
  if (posting) throw posting;
}

Deno.serve(async request => {
  let origin: string;
  try {
    origin = previewEdge(env);
    if (env("CLASSFY_PREVIEW_PROJECT_ID") !== project || !env("ASAAS_SANDBOX_KEY")?.startsWith("$aact_hmlg_")) throw new Error();
  } catch { return new Response(null, { status: 503 }); }
  const headers = { "Access-Control-Allow-Origin": origin, "Vary": "Origin",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Content-Type": "application/json" };
  const reply = (status: number, body: object = {}) => new Response(JSON.stringify(body), { status, headers });
  const hook = request.headers.has("asaas-access-token");
  if (hook && !authorized(request.headers.get("asaas-access-token"))) return reply(401);
  if (!hook && request.headers.get("Origin") !== origin) return reply(403);
  if (request.method === "OPTIONS") return reply(200);
  if (request.method !== "POST") return reply(405);
  const db = database();
  try {
    const body = await request.json();
    if (hook) {
      if (methods.includes(body.event)) await reconcile(db, body.payment?.id);
      return reply(200);
    }
    const token = request.headers.get("Authorization")?.replace(/^Bearer /, "");
    if (!token) return reply(401);
    const { data: { user } } = await db.auth.getUser(token);
    if (!user) return reply(401);
    if (body.action === "cancel") {
      const { data: member } = await db.from("classfy_memberships").select("subscription_id,checkout_id")
        .eq("subscriber_id", user.id).is("superseded_at", null).gt("paid_until", new Date().toISOString()).single();
      if (!member?.subscription_id.startsWith("asaas:")) return reply(409);
      const { data: order } = await db.from("classfy_asaas_orders").select("subscription_ref,session_id")
        .eq("checkout_id", member.checkout_id).single();
      if (!order || "asaas:" + order.subscription_ref !== member.subscription_id) return reply(409);
      if (order.subscription_ref !== order.session_id) {
        await asaas("/subscriptions/" + encodeURIComponent(order.subscription_ref), undefined, "DELETE");
      }
      const { error } = await db.rpc("classfy_cancel", { p_subscription: member.subscription_id, p_subscriber: user.id });
      if (error) throw error;
      return reply(200);
    }
    if (!uuid.test(body.checkoutId)) return reply(400);
    const { data: quote } = await db.from("classfy_checkouts").select("*")
      .eq("id", body.checkoutId).eq("subscriber_id", user.id).single();
    if (!quote || quote.installments !== 1 || Date.now() - Date.parse(quote.created_at) > 1800000) return reply(409);
    billingPrice(quote);
    const { data: member, error: accessError } = await db.from("classfy_memberships").select("subscription_id")
      .eq("subscriber_id", user.id).is("superseded_at", null).gt("paid_until", new Date().toISOString()).maybeSingle();
    if (accessError || member) return reply(409);
    const { error: reserved } = await db.from("classfy_asaas_orders").insert({ checkout_id: quote.id });
    if (reserved) return reply(409);
    const session = await asaas("/checkouts", checkoutBody(quote, origin));
    if (!uuid.test(session.id) || session.link !== "https://sandbox.asaas.com/000/checkoutSession/show/" + session.id ||
        session.externalReference !== quote.id || session.status !== "ACTIVE") throw new Error("wrong_session");
    const { error } = await db.from("classfy_asaas_orders").update({ session_id: session.id }).eq("checkout_id", quote.id);
    if (error) throw error;
    return reply(200, { url: session.link });
  } catch (error) {
    console.error("Asaas Preview", error instanceof Error ? error.message : "database_error");
    return reply(503);
  }
});
