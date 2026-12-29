import { Check, Play } from "lucide-react";
import { Link } from "react-router-dom";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { deviceLimits, officialPlans, type OfficialPlan } from "@/config/officialPlans";
import { FounderStar, PlanCrown } from "./PlanCrown";

type Props = {
  plan: OfficialPlan;
  founder: boolean;
  close: () => void;
};

export function SubscriptionConfirmation({ plan, founder, close }: Props) {
  const level = plan.id === "fundador" ? "standard" : plan.id;
  const devices = deviceLimits[officialPlans.findIndex(item => item.id === level)];
  const founderWelcome = founder && level === "standard";
  const benefits = {
    standard: "Assista às masterclasses Standard completas, sem anúncios.",
    plus: "Explore as masterclasses Standard e Pro completas, sem anúncios.",
    premium: "Acesse todas as masterclasses e baixe aulas para assistir offline.",
  };

  return (
    <Dialog open onOpenChange={open => { if (!open) close(); }}>
      <DialogContent className="classfy-payment subscription-confirmation" data-plan={level}>
        <div className="confirmation-heading">
          <img src="/brand/classfy-simbolo-vermelho.svg" alt="Classfy" width="32" height="24" />
          <p><Check size={17} aria-hidden /> Pagamento confirmado</p>
          <div className="confirmation-emblem">
            {founderWelcome ? <FounderStar size={74} /> : <PlanCrown plan={level} size={64} />}
          </div>
          <DialogTitle>{founderWelcome ? "Hoje e para sempre!" : <>Seu {plan.title} está ativo<span>.</span></>}</DialogTitle>
          <DialogDescription>
            {founderWelcome ? "Agradecemos por acreditar na Classfy desde o início." : "Agradecemos por fazer parte da Classfy."}
          </DialogDescription>
        </div>
        <div className="confirmation-body">
          {founderWelcome && <div className="confirmation-founder">
            <h3>Você ganhou o selo Fundador</h3>
            <p>A estrela dourada aparece ao lado do seu nome por fazer parte da primeira turma da Classfy. Ela continua com você mesmo se mudar de plano e sai só no cancelamento.</p>
          </div>}
          <p>{benefits[level]} Você pode usar {devices === 1 ? "1 dispositivo" : devices + " dispositivos"}.</p>
          <Link to="/?mode=explore" className="plans-button plans-button--dark">
            <Play size={17} fill="currentColor" aria-hidden /> Explorar aulas
          </Link>
          <Link to="/conta" className="confirmation-account">
            {founder && <FounderStar decorative size={17} />}
            {founder ? "Ver meu selo no perfil" : "Ver minha conta"}
          </Link>
        </div>
      </DialogContent>
    </Dialog>
  );
}
