import { billingPrice, classfyPrices, invoiceArguments, periodEnd, type Checkout, type ClassfyPlan } from "./classfy-billing.ts";

function check(condition: boolean) {
  if (!condition) throw new Error("Unexpected billing result");
}

Deno.test("three plans use six price keys and exact totals", () => {
  const keys = new Set<string>();
  for (const plan of Object.keys(classfyPrices) as ClassfyPlan[]) {
    check(classfyPrices[plan].annual === classfyPrices[plan].monthly * 10);
    for (const period of ["annual", "monthly"] as const) {
      const quote = { id: "quote", subscriber_id: "user", plan, period, installments: period === "annual" ? 12 : 1,
        price_cents: classfyPrices[plan][period] };
      const price = billingPrice(quote);
      keys.add(price.stripeKey);
      check(price.cents === quote.price_cents);
      check(price.interval === (period === "annual" ? "year" : "month"));
    }
  }
  check(keys.size === 6);
});

Deno.test("rejects overpayment, price manipulation, and installments outside the offer", () => {
  const quote: Checkout = { id: "quote", subscriber_id: "user", plan: "fundador", period: "monthly", price_cents: 990, installments: 1 };
  const paidAt = new Date("2026-01-31T12:00:00Z");
  const until = periodEnd(paidAt, "monthly");
  check(until.toISOString() === "2026-02-28T12:00:00.000Z");
  for (const attempt of [
    () => billingPrice({ ...quote, installments: 2 }),
    () => billingPrice({ ...quote, price_cents: 1 }),
    () => billingPrice({ ...quote, period: "annual", price_cents: 9900, installments: 13 }),
    () => invoiceArguments(quote, { subscription: "sub", invoice: "invoice", paidAt, until, gross: 990, net: 991 }),
  ]) {
    let blocked = false;
    try { attempt(); } catch { blocked = true; }
    check(blocked);
  }
});

Deno.test("old prices are valid only for existing Stripe invoices", () => {
  const previous: Checkout = { id: "quote", subscriber_id: "user", plan: "plus", period: "annual", price_cents: 39900, installments: 1 };
  check(billingPrice(previous, true).stripeKey === "STRIPE_PLUS_ANNUAL_PRICE_ID");
  check(billingPrice({ ...previous, price_cents: 19900 }).stripeKey === "STRIPE_PLUS_ANNUAL_V2_PRICE_ID");
  let blocked = false;
  try { billingPrice(previous); } catch { blocked = true; }
  check(blocked);
});
