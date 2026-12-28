import { billingPrice, classfyPrices, invoiceArguments, periodEnd, type Checkout, type ClassfyPlan } from "./classfy-billing.ts";

function check(condition: boolean) {
  if (!condition) throw new Error("Unexpected billing result");
}

Deno.test("the eight offers use independent price keys and exact totals", () => {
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
  check(keys.size === 8);
});

Deno.test("rejects overpayment, price manipulation, and installments outside the offer", () => {
  const quote: Checkout = { id: "quote", subscriber_id: "user", plan: "fundador", period: "monthly", price_cents: 1990, installments: 1 };
  const paidAt = new Date("2026-01-31T12:00:00Z");
  const until = periodEnd(paidAt, "monthly");
  check(until.toISOString() === "2026-02-28T12:00:00.000Z");
  for (const attempt of [
    () => billingPrice({ ...quote, installments: 2 }),
    () => billingPrice({ ...quote, price_cents: 1 }),
    () => billingPrice({ ...quote, period: "annual", price_cents: 19900, installments: 13 }),
    () => invoiceArguments(quote, { subscription: "sub", invoice: "invoice", paidAt, until, gross: 1990, net: 1991 }),
  ]) {
    let blocked = false;
    try { attempt(); } catch { blocked = true; }
    check(blocked);
  }
});
