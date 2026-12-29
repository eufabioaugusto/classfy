import { supabase } from "@/integrations/supabase/client";
import { clearReferralClaim, resolveReferralClaim, REFERRAL_WINDOW_MS } from "@/lib/referrals/attribution";
import { validateReferral } from "@/lib/referrals/validate";
import type { BillingPeriod, OfficialPlan } from "@/config/officialPlans";

export function isStripeCheckout(value: string, live: boolean) {
  let target: URL;
  try { target = new URL(value); } catch { return false; }
  return target.origin === "https://checkout.stripe.com" &&
    !target.username && !target.password &&
    /^\/(?:c|g)\/pay\/cs_(?:live|test)_[a-zA-Z0-9]+$/.test(target.pathname) &&
    target.pathname.includes(live ? "/cs_live_" : "/cs_test_");
}

export function isAsaasSandboxCheckout(value: string) {
  return /^https:\/\/sandbox\.asaas\.com\/000\/checkoutSession\/show\/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);
}

export async function startOfficialCheckout(plan: OfficialPlan, period: BillingPeriod, installments: number, code: string, payment?: {
  payer: { name: string; cpfCnpj: string; phone: string };
  card?: { holderName: string; number: string; expiryMonth: string; expiryYear: string; ccv: string };
  postalCode: string; addressNumber: string;
}) {
  const claim = await resolveReferralClaim(validateReferral);
  const { data: quote, error } = await supabase.rpc("classfy_checkout", {
    p_plan: plan.id, p_period: period, p_installments: installments,
    p_code: code.trim() || undefined, p_click: claim?.code,
    p_clicked_at: claim && new Date(claim.expires - REFERRAL_WINDOW_MS).toISOString(),
  });
  if (error || !quote || quote.price_cents !== plan[period]) {
    throw new Error(error?.message.includes("invalid_creator_code") ? "Código de indicação inválido." : "Confira o preço e tente novamente.");
  }
  const preview = import.meta.env.MODE === "preview";
  const asaas = preview || import.meta.env.MODE === "production";
  if (asaas && !payment) throw new Error("Escolha uma forma de pagamento.");
  const result = await supabase.functions.invoke(asaas ? "classfy-asaas" : "classfy-checkout", { body: { checkoutId: quote.id, ...(asaas ? { payment } : {}) } });
  if (asaas) {
    if (result.error || !result.data?.accepted) throw new Error("Não foi possível confirmar. Consulte o pagamento antes de tentar novamente.");
    return { ...result.data, checkoutId: quote.id };
  }
  if (result.error || !result.data) throw new Error("Não foi possível confirmar a assinatura.");
  const live = import.meta.env.MODE === "production";
  if (import.meta.env.MODE !== "staging" && !result.data.url) throw new Error("O provedor não retornou uma sessão de pagamento.");
  if (result.data.url) {
    if (!(preview ? isAsaasSandboxCheckout(result.data.url) : live && isStripeCheckout(result.data.url, true))) {
      throw new Error("Destino do checkout recusado.");
    }
  } else clearReferralClaim();
  return { ...result.data, checkoutId: quote.id };
}
