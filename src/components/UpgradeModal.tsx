import { ArrowRight, LockKeyhole, Sparkles } from "lucide-react";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { officialPlans, formatBRL } from "@/config/officialPlans";
import type { PaidPlan } from "@/config/planOffers";
import { useNavigate } from "react-router-dom";

interface UpgradeModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  requiredPlan?: PaidPlan;
}

export const UpgradeModal = ({ open, onOpenChange, requiredPlan = "pro" }: UpgradeModalProps) => {
  const navigate = useNavigate();
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="upgrade-sheet w-full sm:w-[85%] sm:max-w-[900px] p-0 overflow-hidden border-l border-border">
        <ScrollArea className="h-full">
          <div className="upgrade-sheet__inner">
            <div className="upgrade-sheet__intro">
              <span className="upgrade-sheet__icon"><Sparkles size={20} /></span>
              <span className="upgrade-sheet__eyebrow">ESCOLHA SEU RITMO</span>
              <h2>Continue de onde sua curiosidade levou você.</h2>
              <p>{requiredPlan === "premium" ? "Este conteúdo pede Premium. Veja o que o plano libera antes de escolher." : "Assista com mais liberdade e aprofunde seus estudos com a Classy."}</p>
              <span className="upgrade-sheet__requirement"><LockKeyhole size={14} /> {requiredPlan === "premium" ? "Acesso necessário: Premium" : "Acesso por assinatura"}</span>
            </div>
            <div className="upgrade-sheet__cards">
              {officialPlans.filter(plan => requiredPlan !== "premium" || plan.id === "premium").map(plan => (
                <article className="plans-price-card" key={plan.id}>
                  <div className="plans-price-card__head"><h3>{plan.title}</h3></div>
                  <p className="plans-price-card__intro">{formatBRL(plan.annual)} por ano{import.meta.env.MODE === "preview" ? " em parcela única" : ", parcelável"}</p>
                  <p>{formatBRL(plan.monthly)} por mês, sem fidelidade</p>
                  <button type="button" className="plans-button plans-button--dark" onClick={() => {
                    onOpenChange(false);
                    navigate("/planos");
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
