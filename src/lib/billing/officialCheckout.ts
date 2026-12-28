import { supabase } from "@/integrations/supabase/client";
import { clearReferralClaim, readReferralClaim, REFERRAL_WINDOW_MS } from "@/lib/referrals/attribution";
import type { BillingPeriod, OfficialPlan } from "@/config/officialPlans";

export function isStripeTestCheckout(value: string) {
  const target = new URL(value);
  return target.origin === "https://checkout.stripe.com" &&
    !target.username && !target.password &&
    /^\/(?:c|g)\/pay\/cs_test_[a-zA-Z0-9]+$/.test(target.pathname);
}

export async function startOfficialCheckout(plan: OfficialPlan, period: BillingPeriod, installments: number, code: string) {
  const claim = readReferralClaim();
  const { data: quote, error } = await supabase.rpc("classfy_checkout", {
    p_plan: plan.id, p_period: period, p_installments: installments,
    p_code: code.trim() || undefined, p_click: claim?.code,
    p_clicked_at: claim && new Date(claim.expires - REFERRAL_WINDOW_MS).toISOString(),
  });
  if (error || !quote || quote.price_cents !== plan[period]) {
    throw new Error(error?.message.includes("invalid_creator_code") ? "Código de indicação inválido." : "Confira o preço e tente novamente.");
  }
  const result = await supabase.functions.invoke("classfy-checkout", { body: { checkoutId: quote.id } });
  if (result.error || !result.data) throw new Error("Não foi possível confirmar a assinatura.");
  if (import.meta.env.MODE === "preview" && !result.data.url) throw new Error("O Stripe não retornou uma sessão de teste.");
  if (result.data.url) {
    if (!isStripeTestCheckout(result.data.url)) {
      throw new Error("Destino do checkout recusado.");
    }
  } else clearReferralClaim();
  return { ...result.data, checkoutId: quote.id };
}
