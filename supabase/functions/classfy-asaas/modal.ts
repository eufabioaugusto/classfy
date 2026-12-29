import type { Checkout } from "../_shared/classfy-billing.ts";
import { validCep, validCpf, validMobile } from "../_shared/classfy-payer.ts";

type RequestPayment = {
  payer: { name: string; cpfCnpj: string; phone: string };
  card?: { holderName: string; number: string; expiryMonth: string; expiryYear: string; ccv: string };
  postalCode: string;
  addressNumber: string;
};

type Api = (path: string, data?: object) => Promise<any>;

export function validPayment(payment: RequestPayment, quote: Checkout) {
  const { payer, card, postalCode, addressNumber } = payment;
  if (!payer || typeof payer.name !== "string" || !payer.name.trim() || payer.name.length > 100 ||
    !validCpf(payer.cpfCnpj) || !validMobile(payer.phone) || quote.installments > 10) return false;
  if (!card) return quote.installments === 1;
  return /^\d{13,19}$/.test(card.number) && /^(0[1-9]|1[0-2])$/.test(card.expiryMonth) &&
    /^20\d{2}$/.test(card.expiryYear) && /^\d{3,4}$/.test(card.ccv) && validCep(postalCode) &&
    typeof addressNumber === "string" && !!addressNumber.trim() && addressNumber.length <= 16;
}

export async function createPayment(api: Api, quote: Checkout, payment: RequestPayment, email: string, ip: string) {
  const { payer, card, postalCode, addressNumber } = payment;
  const { id: customer } = await api("/customers", {
    name: payer.name, cpfCnpj: payer.cpfCnpj, email, mobilePhone: payer.phone,
    notificationDisabled: true, externalReference: quote.id,
  });
  if (!/^cus_\d+$/.test(customer)) throw new Error("invalid_customer");
  const monthly = quote.period === "monthly";
  const value = quote.price_cents / 100;
  const today = new Date(Date.now() - 3 * 3600000);
  const date = today.toISOString().slice(0, 10);
  const description = "Classfy " + (quote.plan === "plus" ? "Pro" : quote.plan === "premium" ? "Premium" : "Standard") +
    (monthly ? " mensal" : " anual");
  if (!card && monthly) {
    const start = new Date(today);
    const day = start.getUTCDate();
    start.setUTCDate(1);
    start.setUTCMonth(start.getUTCMonth() + 1);
    const lastDay = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate();
    start.setUTCDate(Math.min(day, lastDay));
    const auth = await api("/pix/automatic/authorizations", {
      customerId: customer, contractId: quote.id.replaceAll("-", ""), frequency: "MONTHLY",
      startDate: start.toISOString().slice(0, 10), value, description, paymentCreationMode: "SUBSCRIPTION",
      retryPolicy: "NOT_ALLOWED", immediateQrCode: { originalValue: value, expirationSeconds: 3600 },
    });
    if (auth.customerId !== customer || auth.value !== value || auth.paymentCreationMode !== "SUBSCRIPTION" ||
        !auth.encodedImage || !auth.payload) throw new Error("invalid_authorization");
    return { reference: auth.id, pixReference: auth.immediateQrCode.conciliationIdentifier, qr: { image: auth.encodedImage, payload: auth.payload, expiresAt: auth.immediateQrCode.expirationDate } };
  }
  const common = { customer, description, externalReference: quote.id, billingType: card ? "CREDIT_CARD" : "PIX" };
  const credit = card ? {
    creditCard: { holderName: payer.name, number: card.number, expiryMonth: card.expiryMonth, expiryYear: card.expiryYear, ccv: card.ccv },
    creditCardHolderInfo: { name: payer.name, email, cpfCnpj: payer.cpfCnpj, postalCode, addressNumber, phone: payer.phone },
    remoteIp: ip,
  } : {};
  if (monthly) {
    const subscription = await api("/subscriptions", { ...common, ...credit, cycle: "MONTHLY", nextDueDate: date, value });
    if (subscription.customer !== customer || subscription.value !== value) throw new Error("invalid_subscription");
    return { reference: subscription.id };
  }
  const charge = await api("/payments", { ...common, ...credit, dueDate: date,
    ...(quote.installments > 1 ? { installmentCount: quote.installments, totalValue: value } : { value }) });
  if (charge.customer !== customer || !/^pay_[\w-]+$/.test(charge.id)) throw new Error("invalid_charge");
  if (card) return { reference: charge.installment || charge.id };
  const qr = await api("/payments/" + charge.id + "/pixQrCode");
  return { reference: charge.id, qr: { image: qr.encodedImage, payload: qr.payload, expiresAt: qr.expirationDate } };
}
