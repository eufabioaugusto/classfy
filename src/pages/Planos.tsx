import { DeviceManager } from "@/components/plans/DeviceManager";
import { AppShell } from "@/components/layout";
import { PlansHero } from "@/components/plans/PlansHero";
import { PlanCards } from "@/components/plans/PlanCards";
import { PlansComparison } from "@/components/plans/PlansComparison";
import { PlansFAQ } from "@/components/plans/PlansFAQ";
import { PlansCTA } from "@/components/plans/PlansCTA";
import "@/styles/plans-v2.css";

export default function Planos() {
  return (
    <AppShell variant="home" title="Planos">
      <div className="plans-v2">
        <PlansHero />
        <PlanCards />
        <DeviceManager />
        <PlansComparison />
        <PlansFAQ />
        <PlansCTA />
      </div>
    </AppShell>
  );
}
