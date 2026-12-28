import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { formatBRL, officialPlans, type BillingPeriod, type OfficialPlan } from "@/config/officialPlans";
import { readReferralClaim } from "@/lib/referrals/attribution";

export function PlanCards() {
  const staging = import.meta.env.MODE === "staging";
  const [period, setPeriod] = useState<BillingPeriod>("annual");
  const [selected, setSelected] = useState<OfficialPlan | null>(null);
  const [code, setCode] = useState("");
  const [summary, setSummary] = useState("");

  return (
    <section id="plans" className="plans-pricing" aria-labelledby="plans-pricing-title">
      <div className="plans-container">
        <div className="plans-section-heading">
          <h2 id="plans-pricing-title">Escolha seu plano</h2>
          <p>O anual pode ser parcelado. O mensal é sem fidelidade.</p>
          <div className="plans-period" role="group" aria-label="Período de cobrança">
            <button aria-pressed={period === "annual"} onClick={() => { setPeriod("annual"); setSummary(""); }}>Anual parcelável</button>
            <button aria-pressed={period === "monthly"} onClick={() => { setPeriod("monthly"); setSummary(""); }}>Mensal</button>
          </div>
        </div>
        <div className="plans-pricing__grid">
          {officialPlans.map(plan => (
            <article key={plan.id} className="plans-price-card">
              <div className="plans-price-card__head"><h3>{plan.title}</h3></div>
              <div className="plans-price-card__price">
                <strong>{formatBRL(plan[period])}</strong><span>/{period === "annual" ? "ano" : "mês"}</span>
              </div>
              <p>{period === "annual" ? formatBRL(plan.monthly) + "/mês sem fidelidade" : formatBRL(plan.annual) + "/ano parcelável"}</p>
              {staging && <button className="plans-button plans-button--dark" onClick={() => {
                setSelected(plan);
                setSummary("");
                setCode("");
              }}>Escolher {plan.title}<ArrowRight size={16} /></button>}
            </article>
          ))}
        </div>
        {selected && <form className="plans-checkout" onSubmit={event => {
          event.preventDefault();
          const referral = code.trim() || readReferralClaim()?.code;
          setSummary(`Simulação de ${selected.title} por ${formatBRL(selected[period])}. ${referral ? "Código informado: " + referral : "Sem código de indicação."}`);
        }}>
          <p>Homologação local · Simulação sem cobrança</p>
          <h3>{selected.title} · {formatBRL(selected[period])} por {period === "annual" ? "ano" : "mês"}</h3>
          <label>Código de indicação (opcional)
            <input value={code} onChange={e => { setCode(e.target.value); setSummary(""); }}
              pattern="[A-Za-z0-9_\-]{3,50}" maxLength={50} />
          </label>
          <button className="plans-button plans-button--dark" type="submit">Simular checkout</button>
          <p role="status">{summary}</p>
        </form>}
      </div>
    </section>
  );
}
