import { classfyPrices, type ClassfyPeriod, type ClassfyPlan } from "../../supabase/functions/_shared/classfy-billing";
const titles = { fundador: "Fundador", standard: "Standard", plus: "Plus", premium: "Premium" };
export const officialPlans = (Object.keys(titles) as ClassfyPlan[]).map(id => ({
  id, title: titles[id], ...classfyPrices[id],
}));
export type OfficialPlan = typeof officialPlans[number];
export type BillingPeriod = ClassfyPeriod;
export function formatBRL(cents: number) {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
