import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.2";
import { previewEdge } from "../_shared/classfy-preview.ts";
import { billingPrice, type Checkout } from "../_shared/classfy-billing.ts";

import { createPayment, validPayment } from "./modal.ts";
import { sendBillingMail } from "./billing-mail.ts";

const productionProject = "jeqezibfollsvdknfebj";
const previewProject = "rnvhjiokccewxusgdqok";
const live = Deno.env.get("CLASSFY_ENV") === "production";
const base = live ? "https://api.asaas.com/v3" : "https://api-sandbox.asaas.com/v3";
const keyName = live ? "ASAAS_LIVE_KEY" : "ASAAS_SANDBOX_KEY";
const env = (key: string) => Deno.env.get(key);
const methods = ["PAYMENT_CONFIRMED", "PAYMENT_RECEIVED", "PAYMENT_PARTIALLY_REFUNDED", "PAYMENT_REFUNDED"];
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const cents = (value: number) => Math.round(value * 100);
type Payment = {
  id: string; pixQrCodeId?: string; pixTransaction?: string; externalReference?: string; deleted?: boolean; checkoutSession?: string; subscription?: string; installment?: string;
  billingType: string; status: string; value: number; netValue: number;
  paymentDate?: string; confirmedDate?: string; dueDate: string; customer: string;
  refunds?: { status: string; value: number }[];
};
type Order = { checkout_id: string; session_id: string; subscription_ref?: string };

async function asaas(path: string, data?: object, method = data ? "POST" : "GET") {
  const response = await fetch(base + path, {
    method, redirect: "error", signal: AbortSignal.timeout(12000),
    headers: { "Content-Type": "application/json", "User-Agent": "Classfy/1.0", access_token: env(keyName)! },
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

// A Pix paid from another bank account can have a different Asaas customer.
// Bind the first charge to the authorization by its unique QR reference.
async function initialPix(db: ReturnType<typeof database>, order: Order, quote: Checkout & { created_at: string }) {
  if (!order.subscription_ref?.startsWith("pix:") || quote.period !== "monthly") return;
  const auth = await asaas("/pix/automatic/authorizations/" + encodeURIComponent(order.subscription_ref.slice(4)));
  if (auth.status !== "ACTIVE") return;
  const ref = auth.immediateQrCode?.conciliationIdentifier;
  if (!ref || auth.contractId !== quote.id.replaceAll("-", "") || cents(auth.value) !== quote.price_cents ||
      !auth.subscriptionId || auth.paymentCreationMode !== "SUBSCRIPTION") throw new Error("invalid_authorization");
  const customer = await asaas("/customers/" + encodeURIComponent(auth.customerId));
  if (customer.externalReference !== quote.id || customer.id !== auth.customerId) throw new Error("wrong_customer");
  for (let offset = 0; offset < 300; offset += 100) {
    const page = await asaas("/pix/transactions?type=CREDIT&status=DONE&limit=100&offset=" + offset);
    const tx = page.data.find((item: { conciliationIdentifier: string }) => item.conciliationIdentifier === ref);
    if (tx) {
      const payment: Payment = await asaas("/payments/" + encodeURIComponent(tx.payment));
      if (tx.type !== "CREDIT" || tx.status !== "DONE" || tx.refundedValue > 0 || cents(tx.value) !== quote.price_cents ||
          payment.deleted || payment.status !== "RECEIVED" || payment.billingType !== "PIX" || payment.subscription ||
          payment.installment || payment.id !== tx.payment || payment.pixTransaction !== tx.id ||
          payment.pixQrCodeId !== ref || cents(payment.value) !== quote.price_cents) throw new Error("wrong_pix_transaction");
      await settle(db, order, quote, payment, customer);
      return;
    }
    if (!page.hasMore) break;
  }
}

async function reconcile(db: ReturnType<typeof database>, id: string) {
  if (!/^pay_[a-zA-Z0-9_-]+$/.test(id)) throw new Error("invalid_payment");
  const payment: Payment = await asaas("/payments/" + id);
  const lookup = db.from("classfy_asaas_orders").select("*");
  const customer = !payment.checkoutSession && (!payment.subscription || payment.billingType === "PIX")
    ? await asaas("/customers/" + encodeURIComponent(payment.customer)) : null;
  const directId = customer?.externalReference;
  const firstPix = payment.billingType === "PIX" && !payment.subscription && payment.pixQrCodeId && payment.pixTransaction;
  if (customer && !uuid.test(directId) && !firstPix) return;
  let { data, error } = await (payment.checkoutSession
    ? lookup.eq("session_id", payment.checkoutSession)
    : payment.subscription && !customer ? lookup.eq("subscription_ref", payment.subscription)
    : firstPix ? lookup.eq("pix_reference", payment.pixQrCodeId)
    : lookup.eq("checkout_id", directId)).maybeSingle();
  if (error) throw error;
  if (!data && payment.subscription && !payment.checkoutSession && uuid.test(payment.externalReference || "")) {
    const { data: reserved } = await db.from("classfy_asaas_orders").select("checkout_id")
      .eq("checkout_id", payment.externalReference).maybeSingle();
    if (reserved) throw new Error("awaiting_subscription");
  }
  if (!data && firstPix && uuid.test(directId)) {
    const fallback = await db.from("classfy_asaas_orders").select("*").eq("checkout_id", directId).maybeSingle();
    if (fallback.error) throw fallback.error;
    data = fallback.data;
  }
  if (!data) return;
  if (payment.id !== id || payment.deleted) throw new Error("invalid_payment");
  const order = data as Order;
  const { data: quote, error: quoteError } = await db.from("classfy_checkouts").select("*").eq("id", order.checkout_id).single();
  if (quoteError || !quote) throw new Error("missing_quote");
  billingPrice(quote);
  const annual = quote.period === "annual";
  if (!order.session_id) throw new Error("awaiting_order");
  const direct = !uuid.test(order.session_id);
  const automatic = direct && !annual && payment.billingType === "PIX";
  let subscriber = customer;
  if (direct) {
    const payer = customer ?? await asaas("/customers/" + encodeURIComponent(payment.customer));
    if (!order.subscription_ref || (!(automatic && firstPix) &&
        (payer.externalReference !== quote.id || payer.id !== payment.customer))) {
      throw new Error("wrong_customer");
    }
    if (automatic) {
      if (!order.subscription_ref.startsWith("pix:")) throw new Error("wrong_authorization");
      const auth = await asaas("/pix/automatic/authorizations/" + encodeURIComponent(order.subscription_ref.slice(4)));
      if (auth.status !== "ACTIVE" || (!firstPix && auth.customerId !== payment.customer) || cents(auth.value) !== quote.price_cents ||
          auth.contractId !== quote.id.replaceAll("-", "") || payment.installment ||
          (payment.subscription && payment.subscription !== auth.subscriptionId)) {
        throw new Error("invalid_authorization");
      }
      if (!payment.subscription) {
        subscriber = await asaas("/customers/" + encodeURIComponent(auth.customerId));
        if (subscriber.externalReference !== quote.id || subscriber.id !== auth.customerId) throw new Error("wrong_customer");
        const reference = auth.immediateQrCode?.conciliationIdentifier;
        if (!payment.pixTransaction || !reference || payment.pixQrCodeId !== reference) throw new Error("missing_pix_reference");
        const transaction = await asaas("/pix/transactions/" + encodeURIComponent(payment.pixTransaction));
        if (transaction.payment !== payment.id || transaction.conciliationIdentifier !== reference ||
            transaction.type !== "CREDIT" || transaction.status !== "DONE" || cents(transaction.value) !== quote.price_cents) {
          throw new Error("wrong_pix_transaction");
        }
      }
    } else if (order.subscription_ref !== (payment.subscription || payment.installment || id)) {
      throw new Error("wrong_charge");
    }
  }
  if (!automatic && (annual ? payment.subscription || !["PIX", "CREDIT_CARD"].includes(payment.billingType)
    : !payment.subscription || payment.installment || payment.billingType !== "CREDIT_CARD")) throw new Error("wrong_method");
  await settle(db, order, quote, payment, subscriber);
}

async function settle(db: ReturnType<typeof database>, order: Order, quote: Checkout & { created_at: string }, payment: Payment, customer: {name?: string} | null) {
  const id = payment.id;
  const direct = !uuid.test(order.session_id);
  const annual = quote.period === "annual";
  const group: Payment[] = payment.installment
    ? (await asaas("/installments/" + encodeURIComponent(payment.installment) + "/payments?limit=20")).data : [payment];
  if ((direct && group.length !== quote.installments) || !group.length || group.length > 10 || !group.some(p => p.id === id) ||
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
    p_session: order.session_id, p_subscription: direct ? order.subscription_ref : annual ? order.session_id : payment.subscription,
    p_charge: payment.installment || id, p_paid: paid.toISOString(), p_gross: gross, p_net: net, p_refunded: refunded,
  });
  if (posting) throw posting;
  if (!live || refunded > 0) return;

  // An Asaas retry can resume a failed notification after settlement.
  const invoiceId = "asaas:" + (payment.installment || id);
  const { data: mail, error: mailError } = await db.from("classfy_billing_mail")
    .select("activation,sent_at,created_at,invoice:classfy_invoices!inner(paid_at,period_end,gross_cents)")
    .eq("invoice_id", invoiceId).single();
  if (mailError || !mail) throw new Error("billing_mail_missing");
  if (mail.sent_at) return;
  // The provider retains idempotency keys for 24 hours. Avoid blind resends after that.
  if (Date.now() - Date.parse(mail.created_at) >= 24 * 3600000) throw new Error("billing_mail_review");
  const invoice = mail.invoice as unknown as { paid_at: string; period_end: string; gross_cents: number };
  const { data: account, error: accountError } = await db.auth.admin.getUserById(quote.subscriber_id);
  if (accountError || !account.user?.email) throw new Error("billing_email_missing");
  const resendId = await sendBillingMail({
    invoiceId, activation: mail.activation, plan: quote.plan, period: quote.period,
    cents: invoice.gross_cents, installments: group.length, pix: payment.billingType === "PIX",
    paid: date + "T12:00:00-03:00", start: invoice.paid_at, end: invoice.period_end,
    email: account.user.email, name: customer?.name || "Assinante Classfy",
  }, env("RESEND_API_KEY")!);
  const { error: saved } = await db.from("classfy_billing_mail")
    .update({ sent_at: new Date().toISOString(), resend_id: resendId })
    .eq("invoice_id", invoiceId).is("sent_at", null);
  if (saved) throw saved;
}

Deno.serve(async request => {
  let origin: string;
  try {
    if (live) {
      if (env("SUPABASE_URL") !== "https://" + productionProject + ".supabase.co" ||
          env("CLASSFY_PREVIEW_PROJECT_ID") || env("CLASSFY_PREVIEW_ORIGIN") ||
          !env(keyName)?.startsWith("$aact_prod_") || !env("ASAAS_WEBHOOK_TOKEN")) throw new Error();
      origin = request.headers.get("Origin") || "";
      if (!["https://classfy.com.br", "https://www.classfy.com.br", "https://app.classfy.com.br"].includes(origin)) {
        origin = "";
      }
    } else {
      origin = previewEdge(env);
      if (env("CLASSFY_PREVIEW_PROJECT_ID") !== previewProject || !env(keyName)?.startsWith("$aact_hmlg_")) throw new Error();
    }
  } catch { return new Response(null, { status: 503 }); }
  const headers = { "Access-Control-Allow-Origin": origin, "Vary": "Origin",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Content-Type": "application/json" };
  const reply = (status: number, body: object = {}) => new Response(JSON.stringify(body), { status, headers });
  const hook = request.headers.has("asaas-access-token");
  if (hook && !authorized(request.headers.get("asaas-access-token"))) return reply(401);
  if (!hook && (!origin || request.headers.get("Origin") !== origin)) return reply(403);
  if (request.method === "OPTIONS") return reply(200);
  if (request.method !== "POST") return reply(405);
  const db = database();
  try {
    const body = await request.json();
    if (hook) {
      if (methods.includes(body.event)) await reconcile(db, body.payment?.id);
      if (body.event === "PIX_AUTOMATIC_RECURRING_AUTHORIZATION_CANCELLED") {
        const id = body.authorization?.id;
        if (!id || !/^[a-zA-Z0-9_-]+$/.test(id)) return reply(400);
        const { data: order, error } = await db.from("classfy_asaas_orders")
          .select("checkout_id").eq("subscription_ref", "pix:" + id).maybeSingle();
        if (error) throw error;
        if (order) {
          const auth = await asaas("/pix/automatic/authorizations/" + encodeURIComponent(id));
          if (auth.status !== "CANCELLED" && auth.status !== "CANCELED") throw new Error("awaiting_cancellation");
          const { data: member, error: lookupError } = await db.from("classfy_memberships")
            .select("subscriber_id,canceled_at").eq("checkout_id", order.checkout_id)
            .eq("subscription_id", "asaas:pix:" + id).maybeSingle();
          if (lookupError) throw lookupError;
          if (member && !member.canceled_at) {
            const { error: canceled } = await db.rpc("classfy_cancel", { p_subscription: "asaas:pix:" + id, p_subscriber: member.subscriber_id });
            if (canceled) throw canceled;
          }
        }
      }
      return reply(200);
    }
    const token = request.headers.get("Authorization")?.replace(/^Bearer /, "");
    if (!token) return reply(401);
    const { data: { user } } = await db.auth.getUser(token);
    if (!user) return reply(401);
    if (body.action === "confirm_pix") {
      if (!uuid.test(body.checkoutId)) return reply(400);
      const { data: quote } = await db.from("classfy_checkouts").select("*")
        .eq("id", body.checkoutId).eq("subscriber_id", user.id).single();
      if (!quote || Date.now() - Date.parse(quote.created_at) > 24 * 3600000) return reply(409);
      const { data: order } = await db.from("classfy_asaas_orders").select("*").eq("checkout_id", quote.id).single();
      if (!order?.subscription_ref?.startsWith("pix:")) return reply(409);
      billingPrice(quote);
      await initialPix(db, order, quote);
      return reply(200);
    }
    if (body.action === "cancel") {
      const { data: member } = await db.from("classfy_memberships").select("subscription_id,checkout_id")
        .eq("subscriber_id", user.id).is("superseded_at", null).gt("paid_until", new Date().toISOString()).single();
      if (!member?.subscription_id.startsWith("asaas:")) return reply(409);
      const { data: order } = await db.from("classfy_asaas_orders").select("subscription_ref,session_id")
        .eq("checkout_id", member.checkout_id).single();
      if (!order || "asaas:" + order.subscription_ref !== member.subscription_id) return reply(409);
      if (order.session_id === order.subscription_ref) return reply(409);
      if (order.subscription_ref.startsWith("pix:")) {
        await asaas("/pix/automatic/authorizations/" + encodeURIComponent(order.subscription_ref.slice(4)), undefined, "DELETE");
      } else if (order.subscription_ref !== order.session_id && !order.subscription_ref.startsWith("pay_") &&
          (!order.session_id.startsWith("modal:") || order.subscription_ref.startsWith("sub_"))) {
        await asaas("/subscriptions/" + encodeURIComponent(order.subscription_ref), undefined, "DELETE");
      }
      const { error } = await db.rpc("classfy_cancel", { p_subscription: member.subscription_id, p_subscriber: user.id });
      if (error) throw error;
      return reply(200);
    }
    if (live && (env("CLASSFY_ASAAS_ENABLED") !== "true" || !body.payment)) return reply(503);
    if (!uuid.test(body.checkoutId)) return reply(400);
    const { data: quote } = await db.from("classfy_checkouts").select("*")
      .eq("id", body.checkoutId).eq("subscriber_id", user.id).single();
    if (!quote || (!body.payment && quote.installments !== 1) || Date.now() - Date.parse(quote.created_at) > 1800000) return reply(409);
    billingPrice(quote);
    const { data: member, error: accessError } = await db.from("classfy_memberships").select("subscription_id")
      .eq("subscriber_id", user.id).is("superseded_at", null).gt("paid_until", new Date().toISOString()).maybeSingle();
    if (accessError || member) return reply(409);
    if (live) {
      const { data: profile, error } = await db.from("profiles").select("plan,plan_expires_at").eq("id", user.id).single();
      if (error || !profile || (profile.plan !== "free" && (!profile.plan_expires_at || Date.parse(profile.plan_expires_at) > Date.now()))) return reply(409);
    }
    if (body.payment) {
      const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim();
      if (!user.email || !validPayment(body.payment, quote) || (body.payment.card && !ip)) return reply(400);
      const { error: reserveError } = live
        ? await db.rpc("classfy_asaas_reserve", { p_checkout: quote.id, p_subscriber: user.id })
        : await db.from("classfy_asaas_orders").insert({ checkout_id: quote.id, session_id: "modal:" + quote.id });
      if (reserveError) return reply(409);
      const result = await createPayment(asaas, quote, body.payment, user.email, ip || "");
      const reference = quote.period === "monthly" && !body.payment.card ? "pix:" + result.reference : result.reference;
      if (!reference || !/^[a-zA-Z0-9:_-]+$/.test(reference)) throw new Error("bad_reference");
      const { error } = await db.from("classfy_asaas_orders").update({
        session_id: quote.period === "annual" ? reference : "modal:" + quote.id,
        subscription_ref: reference,
        ...("pixReference" in result && result.pixReference ? { pix_reference: result.pixReference } : {}),
      }).eq("checkout_id", quote.id);
      if (error) throw error;
      return reply(200, { accepted: true, qr: result.qr });
    }
    const { error: reserved } = await db.from("classfy_asaas_orders").insert({ checkout_id: quote.id });
    if (reserved) return reply(409);
    const session = await asaas("/checkouts", checkoutBody(quote, origin));
    if (!uuid.test(session.id) || session.link !== "https://sandbox.asaas.com/000/checkoutSession/show/" + session.id ||
        session.externalReference !== quote.id || session.status !== "ACTIVE") throw new Error("wrong_session");
    const { error } = await db.from("classfy_asaas_orders").update({ session_id: session.id }).eq("checkout_id", quote.id);
    if (error) throw error;
    return reply(200, { url: session.link });
  } catch (error) {
    console.error("Asaas", error instanceof Error && /^(asaas_\d+|resend_\d+|billing_mail_\w+|billing_email_missing)$/.test(error.message) ? error.message : "payment_error");
    return reply(503);
  }
});
