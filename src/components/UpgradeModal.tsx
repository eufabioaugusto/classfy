import { ArrowRight, LockKeyhole, Sparkles } from "lucide-react";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { FounderBadge, PlanCrown } from "@/components/plans/PlanCrown";
import { founderOffer, officialPlans, formatBRL, includesTier, minimumPlan, planTitle } from "@/config/officialPlans";
import type { PaidPlan } from "@/config/planOffers";
import { useNavigate } from "react-router-dom";
import "@/styles/plans-v2.css";

interface UpgradeModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  requiredPlan?: PaidPlan;
  minimumTier?: string | null;
}

export const UpgradeModal = ({ open, onOpenChange, requiredPlan = "pro", minimumTier }: UpgradeModalProps) => {
  const navigate = useNavigate();
  const tier = minimumPlan(requiredPlan, minimumTier);
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="upgrade-sheet w-full sm:w-[85%] sm:max-w-[900px] p-0 overflow-hidden border-l border-border">
        <ScrollArea className="h-full">
          <div className="upgrade-sheet__inner">
            <div className="upgrade-sheet__intro">
              <span className="upgrade-sheet__icon"><Sparkles size={20} /></span>
              <span className="upgrade-sheet__eyebrow">ESCOLHA SEU RITMO</span>
              <h2>Continue de onde sua curiosidade levou você.</h2>
              <p>Veja os planos que incluem este conteúdo.</p>
              <span className="upgrade-sheet__requirement"><LockKeyhole size={14} /> Acesso a partir do {planTitle(tier)}</span>
            </div>
            <div className="upgrade-sheet__cards">
              {officialPlans.filter(plan => includesTier(plan.id, tier)).map(plan => plan.id === "standard" ? founderOffer : plan).map(plan => (
                <article className={`plans-price-card plans-price-card--${plan.id === "fundador" ? "standard" : plan.id}`} key={plan.id}>
                  <div className="plans-price-card__head"><h3><PlanCrown plan={plan.id} size={18} /> {plan.title} {plan.id === "fundador" && <FounderBadge />}</h3></div>
                  <p className="plans-price-card__intro">{formatBRL(plan.annual)} por ano{import.meta.env.MODE === "preview" ? " em parcela única" : ", parcelável"}</p>
                  <p>{formatBRL(plan.monthly)} por mês, sem fidelidade</p>
                  <button type="button" className={`plans-button plans-button--${plan.id === "premium" ? "red" : plan.id === "plus" ? "yellow" : "dark"}`} onClick={() => {
                    onOpenChange(false);
                    navigate("/planos#" + plan.id);
                  }}>Ver oferta <ArrowRight size={16} /></button>
                </article>
              ))}
            </div>
            <p className="upgrade-sheet__footer">Cancele quando quiser. <button type="button" onClick={() => { onOpenChange(false); navigate("/planos"); }}>Compare todos os benefícios <ArrowRight size={14} /></button></p>
          </div>
        </ScrollArea>
      </SheetContent>
    </Sheet>
  );
};
