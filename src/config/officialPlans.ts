export const officialPlans = [
  { id: "fundador", title: "Fundador", annual: 11880, monthly: 1990 },
  { id: "standard", title: "Standard", annual: 17880, monthly: 2490 },
  { id: "plus", title: "Plus", annual: 29880, monthly: 3990 },
  { id: "premium", title: "Premium", annual: 47880, monthly: 5990 },
] as const;

export type OfficialPlan = typeof officialPlans[number];
export type BillingPeriod = "annual" | "monthly";
export function formatBRL(cents: number) {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
