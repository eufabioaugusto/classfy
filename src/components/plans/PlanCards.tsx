import { useEffect, useState } from "react";
import { clearReferralClaim } from "@/lib/referrals/attribution";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Check, Info, Minus } from "lucide-react";
import { formatBRL, officialPlans, planTitle, type BillingPeriod, type OfficialPlan } from "@/config/officialPlans";
import { FounderBadge, PlanCrown } from "./PlanCrown";
import { startOfficialCheckout } from "@/lib/billing/officialCheckout";

export function PlanCards() {
  const staging = import.meta.env.MODE === "staging";
  const preview = import.meta.env.MODE === "preview";
  const { user, refreshProfile, profile } = useAuth();
  const navigate = useNavigate();
  const { hash } = useLocation();
  const [busy, setBusy] = useState(false);
  const [installments, setInstallments] = useState(1);
  const [showFounder, setShowFounder] = useState(false);
  const [period, setPeriod] = useState<BillingPeriod>("annual");
  const [selected, setSelected] = useState<OfficialPlan | null>(null);
  const [code, setCode] = useState("");
  const [summary, setSummary] = useState("");
  const [pending, setPending] = useState<{ checkoutId: string; userId: string } | null>(null);

  useEffect(() => {
    if (!pending || pending.userId !== user?.id) return;
    let stopped = false;
    let timer: number;
    const deadline = Date.now() + 5 * 60_000;
    const check = async () => {
      const { data } = await supabase.from("classfy_memberships").select("checkout_id")
        .eq("subscriber_id", pending.userId).eq("checkout_id", pending.checkoutId)
        .is("superseded_at", null).gt("paid_until", new Date().toISOString()).maybeSingle();
      if (stopped) return;
      if (data) {
        clearReferralClaim();
        setPending(null);
        setSelected(null);
        setSummary("Assinatura confirmada.");
        await refreshProfile();
      } else if (Date.now() < deadline) {
        timer = window.setTimeout(check, 4000);
      } else {
        setSummary("A confirmação ainda está pendente. Atualize a página antes de tentar pagar novamente.");
        setPending(null);
      }
    };
    void check();
    return () => { stopped = true; window.clearTimeout(timer); };
  }, [pending, user?.id, refreshProfile]);

  useEffect(() => {
    const [key, billing] = hash.slice(1).split("/");
    const offer = officialPlans.find(plan => plan.id === (key === "fundador" ? "standard" : key));
    if (offer && !profile?.membership) {
      setPeriod(billing === "monthly" ? "monthly" : "annual");
      setSelected(offer);
    }
  }, [hash, profile?.membership]);

  const choose = (plan: OfficialPlan) => {
    setSelected(plan);
    setSummary("");
    setCode("");
  };
  useEffect(() => {
    if (selected) document.getElementById("plan-checkout")?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [selected]);

  return (
    <section id="plans" className="plans-pricing" aria-labelledby="plans-pricing-title">
      <div className="plans-container">
        <div className="plans-section-heading plans-section-heading--center">
          <h2 id="plans-pricing-title">Um plano para cada jornada<span>.</span></h2>
          <p>Plano anual em parcela única. Plano mensal sem fidelidade.</p>
          <div className="plans-period" role="group" aria-label="Período de cobrança">
            <button disabled={busy || !!pending} aria-pressed={period === "monthly"} onClick={() => { setPeriod("monthly"); setSelected(null); setInstallments(1); setSummary(""); }}>Mensal</button>
            <button disabled={busy || !!pending} aria-pressed={period === "annual"} onClick={() => { setPeriod("annual"); setSelected(null); setSummary(""); }}>Anual</button>
          </div>
        </div>
        <div className="plans-pricing__grid">
          {officialPlans.map((plan, index) => {
            const standard = plan.id === "standard";
            const premium = plan.id === "premium";
            const current = profile?.membership?.plan === plan.id || (standard && profile?.membership?.plan === "fundador");
            const devices = [1, 2, 4][index];
            const features = [
              { text: `Acesso em ${devices} ${devices === 1 ? "dispositivo" : "dispositivos"}`, included: true },
              { text: "Vídeos sem anúncios", included: true },
              { text: "Cortes, trailers, vlogs e podcasts", included: true },
              { text: "Primeira aula de cada masterclass", included: true },
              ...officialPlans.map((level, i) => ({ text: "Masterclasses " + level.title, included: i <= index })),
              { text: "Download para assistir offline", included: premium },
            ];
            return (
              <article key={plan.id} className={`plans-price-card plans-price-card--${plan.id}`}>
                <div className="plans-price-card__head">
                  <span className="plans-price-card__icon"><PlanCrown plan={plan.id} size={24} /></span>
                  <h3>{plan.title}</h3>
                  {standard && <button type="button" className="plans-founder" aria-expanded={showFounder}
                    aria-controls="founder-note" onClick={() => setShowFounder(!showFounder)}>
                    Fundador <Info size={14} />
                  </button>}
                  {standard && <p id="founder-note" hidden={!showFounder}>O selo Fundador identifica a oferta de lançamento do Standard.</p>}
                </div>
                <div className="plans-price-card__price">
                  <span>R$</span><strong>{formatBRL(plan[period]).replace(/^R\$\s*/, "")}</strong><span>/{period === "annual" ? "ano" : "mês"}</span>
                </div>
                <p className="plans-price-card__intro">{period === "annual"
                  ? `Equivale a ${formatBRL(plan.annual / 12)} por mês`
                  : `Anual por ${formatBRL(plan.annual)} com 2 meses grátis`}</p>
                <div className="plans-price-card__divider" />
                <ul>{features.map(({ text, included }) => <li key={text} className={included ? "" : "plans-excluded"}>
                  {included ? <Check size={18} strokeWidth={2.5} aria-label="Incluído" /> : <Minus size={18} aria-label="Não incluído" />}
                  <span>{text}</span>
                </li>)}</ul>
                <button type="button" id={"choose-" + plan.id} disabled={busy || !!pending || (!!profile?.membership && !current)}
                  className={`plans-button plans-button--${premium ? "red" : "dark"}`}
                  onClick={() => current ? document.getElementById("plan-checkout")?.scrollIntoView({ block: "center" }) : choose(plan)}>
                  {current ? "Gerenciar assinatura" : "Escolher " + plan.title}
                </button>
              </article>
            );
          })}
        </div>
        <p className="plans-pricing__note">{period === "annual" && "2 meses grátis no anual. "} {preview && "Preview · Assinaturas de teste."}</p>
        {(staging || preview) && profile?.membership && <div id="plan-checkout" className="plans-checkout plans-price-card">
          <p>Seu plano {planTitle(profile.membership.plan)} {["fundador", "standard"].includes(profile.membership.plan) && <FounderBadge />} está ativo até {new Date(profile.membership.paid_until).toLocaleDateString("pt-BR")}.</p>
          {profile.membership.canceled_at ? <p>Renovação cancelada. O acesso continua até o vencimento.</p> :
            <button className="plans-button plans-button--dark" disabled={busy} onClick={async () => {
              setBusy(true);
              const { error } = await supabase.functions.invoke("classfy-cancel", { body: {} });
              if (error) setSummary("Não foi possível cancelar.");
              else await refreshProfile();
              setBusy(false);
            }}>Cancelar renovação</button>}
        </div>}
        {selected && !profile?.membership && <form id="plan-checkout" className="plans-checkout plans-price-card" onSubmit={event => {
          event.preventDefault();
          if (!user) { navigate("/auth", { state: { from: "/planos#" + selected.id + "/" + period } }); return; }
          if (busy || pending) return;
          const payment = preview ? window.open("about:blank", "_blank") : null;
          if (preview && !payment) { setSummary("Permita a abertura de uma nova aba para pagar."); return; }
          if (payment) payment.opener = null;
          setBusy(true);
          void startOfficialCheckout(selected, period, installments, code).then(async result => {
            if (result.url && payment) {
              if (payment.closed) throw new Error("A aba de pagamento foi fechada.");
              payment.location.replace(result.url);
              setPending({ checkoutId: result.checkoutId, userId: user.id });
              setSummary("Conclua o pagamento na outra aba. A confirmação aparecerá aqui.");
              return;
            }
            if (result.url) { window.location.assign(result.url); return; }
            await refreshProfile();
            setSummary(`Assinatura simulada de ${selected.title} confirmada. Acesso até ${new Date(result.paid_until).toLocaleDateString("pt-BR")}.`);
          }).catch(error => { payment?.close(); setSummary(error.message); }).finally(() => setBusy(false));
        }}>
          {staging && <p>Homologação local · Simulação sem cobrança</p>}
          {preview && <p>Stripe em modo de teste · Pagamento em parcela única</p>}
          <h3>{selected.title} {selected.id === "standard" && <FounderBadge />} · {formatBRL(selected[period])} por {period === "annual" ? "ano" : "mês"}</h3>
          {period === "annual" && <p>12 meses pelo preço de 10. Você economiza {formatBRL(selected.monthly * 2)}.</p>}
          {selected.id === "standard" && <p>Preço de lançamento da primeira leva com acesso Standard.</p>}
          {period === "annual" && staging && <label>Parcelas simuladas
            <select value={installments} onChange={e => setInstallments(Number(e.target.value))}>
              {Array.from({ length: 12 }, (_, i) => <option key={i} value={i+1}>{i+1}x de {formatBRL(Math.floor(selected.annual / (i+1)))}{selected.annual % (i+1) ? " · ajuste de centavos" : ""}</option>)}
            </select>
          </label>}
          <label>Código de indicação (opcional)
            <input value={code} onChange={e => { setCode(e.target.value); setSummary(""); }}
              pattern="[A-Za-z0-9_\-]{3,50}" maxLength={50} />
          </label>
          <button className={`plans-button plans-button--${selected.id === "premium" ? "red" : selected.id === "plus" ? "yellow" : "dark"}`} type="submit" disabled={busy || !!pending}>{!user ? "Entrar para assinar" : staging ? "Simular checkout" : "Continuar para pagamento"}</button>
          {pending && <button type="button" onClick={() => { setPending(null); setSummary("Confira se o pagamento foi concluído antes de tentar novamente."); }}>Parar de acompanhar</button>}
          {summary && <p role="status">{summary}</p>}
        </form>}
      </div>
    </section>
  );
}
