import { classfyPrices, type ClassfyPeriod, type ClassfyPlan } from "../../supabase/functions/_shared/classfy-billing";
const titles = { standard: "Standard", plus: "Plus", premium: "Premium" };
export const officialPlans = (Object.keys(titles) as Array<keyof typeof titles>).map(id => ({
  id, title: titles[id], ...classfyPrices[id],
}));
export const founderOffer = { id: "fundador", title: "Standard", ...classfyPrices.fundador } as const;
export type OfficialPlan = typeof officialPlans[number] | typeof founderOffer;

export function planTitle(plan?: string | null) {
  if (plan === "fundador") return founderOffer.title;
  return officialPlans.find(offer => offer.id === plan)?.title ?? (plan === "pro" ? "Pro" : "Free");
}

export function minimumPlan(visibility?: string | null, tier?: string | null) {
  if (tier === "fundador") return "standard";
  return officialPlans.find(offer => offer.id === tier)?.id ?? (visibility === "premium" ? "premium" : "standard");
}

export function includesTier(plan: string, required: ClassfyPlan) {
  if (plan === "pro") return required !== "premium";
  const rank = (id: string) => officialPlans.findIndex(offer => offer.id === (id === "fundador" ? "standard" : id));
  return rank(plan) >= rank(required);
}

export type BillingPeriod = ClassfyPeriod;
export function formatBRL(cents: number) {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
