export const classfyPrices = {
  fundador: { annual: 1990 * 10, monthly: 1990 },
  standard: { annual: 2490 * 10, monthly: 2490 },
  plus: { annual: 3990 * 10, monthly: 3990 },
  premium: { annual: 5990 * 10, monthly: 5990 },
} as const;

export type ClassfyPlan = keyof typeof classfyPrices;
export type ClassfyPeriod = "annual" | "monthly";
export interface Checkout {
  id: string;
  subscriber_id: string;
  plan: ClassfyPlan;
  period: ClassfyPeriod;
  installments: number;
  price_cents: number;
}

export function billingPrice(quote: Checkout) {
  const cents = classfyPrices[quote.plan]?.[quote.period];
  if (!cents || quote.price_cents !== cents) throw new Error("invalid_price");
  if (!Number.isInteger(quote.installments) || quote.installments < 1 ||
      quote.installments > (quote.period === "annual" ? 12 : 1)) throw new Error("invalid_installments");
  return {
    cents,
    interval: quote.period === "annual" ? "year" : "month",
    stripeKey: `STRIPE_${quote.plan.toUpperCase()}_${quote.period.toUpperCase()}_PRICE_ID`,
  };
}

export function periodEnd(start: Date, period: ClassfyPeriod) {
  const end = new Date(start);
  const originalDay = end.getUTCDate();
  end.setUTCDate(1);
  end.setUTCMonth(end.getUTCMonth() + (period === "annual" ? 12 : 1));
  const lastDay = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate();
  end.setUTCDate(Math.min(originalDay, lastDay));
  return end;
}

export function invoiceArguments(quote: Checkout, event: {
  subscription: string; invoice: string; paidAt: Date; until: Date; gross: number; net: number;
}) {
  const price = billingPrice(quote);
  if (event.gross !== price.cents || !Number.isInteger(event.net) || event.net <= 0 || event.net > event.gross) {
    throw new Error("invalid_invoice");
  }
  return {
    p_checkout: quote.id, p_subscription: event.subscription, p_invoice: event.invoice,
    p_paid_at: event.paidAt.toISOString(), p_period_end: event.until.toISOString(),
    p_gross: event.gross, p_net: event.net,
  };
}

export function reversalArguments(payment: string, invoice: string | null, event: string, kind: "refund" | "chargeback", cents: number) {
  if (!payment || !event || !Number.isSafeInteger(cents) || cents <= 0) throw new Error("invalid_reversal");
  return { p_payment: payment, p_invoice: invoice, p_event: event, p_kind: kind, p_amount: cents };
}
