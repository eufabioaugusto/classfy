import { useEffect, useState } from "react";
import { clearReferralClaim } from "@/lib/referrals/attribution";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { ArrowRight } from "lucide-react";
import { formatBRL, officialPlans, type BillingPeriod, type OfficialPlan } from "@/config/officialPlans";
import { startOfficialCheckout } from "@/lib/billing/officialCheckout";

export function PlanCards() {
  const staging = import.meta.env.MODE === "staging";
  const preview = import.meta.env.MODE === "preview";
  const { user, refreshProfile, profile } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [installments, setInstallments] = useState(1);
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

  return (
    <section id="plans" className="plans-pricing" aria-labelledby="plans-pricing-title">
      <div className="plans-container">
        {preview && <p role="status">Preview · Assinaturas de teste</p>}
        <div className="plans-section-heading">
          <h2 id="plans-pricing-title">Escolha seu plano</h2>
          <p>{preview ? "O anual é cobrado em parcela única." : "O anual pode ser parcelado."} O mensal é sem fidelidade.</p>
          <div className="plans-period" role="group" aria-label="Período de cobrança">
            <button disabled={busy || !!pending} aria-pressed={period === "annual"} onClick={() => { setPeriod("annual"); setSummary(""); }}>{preview ? "Anual" : "Anual parcelável"}</button>
            <button disabled={busy || !!pending} aria-pressed={period === "monthly"} onClick={() => { setPeriod("monthly"); setInstallments(1); setSummary(""); }}>Mensal</button>
          </div>
        </div>
        <div className="plans-pricing__grid">
          {officialPlans.map(plan => (
            <article key={plan.id} className="plans-price-card">
              <div className="plans-price-card__head"><h3>{plan.title}</h3></div>
              <div className="plans-price-card__price">
                <strong>{formatBRL(plan[period])}</strong><span>/{period === "annual" ? "ano" : "mês"}</span>
              </div>
              <p>{period === "annual" ? formatBRL(plan.monthly) + "/mês sem fidelidade" : formatBRL(plan.annual) + (preview ? "/ano" : "/ano parcelável")}</p>
              <button disabled={busy || !!pending} className="plans-button plans-button--dark" onClick={() => {
                setSelected(plan);
                setSummary("");
                setCode("");
              }}>Escolher {plan.title}<ArrowRight size={16} /></button>
            </article>
          ))}
        </div>
        {(staging || preview) && profile?.membership && <div className="plans-checkout">
          <p>Seu plano {officialPlans.find(plan => plan.id === profile.membership?.plan)?.title} está ativo até {new Date(profile.membership.paid_until).toLocaleDateString("pt-BR")}.</p>
          {profile.membership.canceled_at ? <p>Renovação cancelada. O acesso continua até o vencimento.</p> :
            <button className="plans-button plans-button--dark" disabled={busy} onClick={async () => {
              setBusy(true);
              const { error } = await supabase.functions.invoke("classfy-cancel", { body: {} });
              if (error) setSummary("Não foi possível cancelar.");
              else await refreshProfile();
              setBusy(false);
            }}>Cancelar renovação</button>}
        </div>}
        {selected && !profile?.membership && <form className="plans-checkout" onSubmit={event => {
          event.preventDefault();
          if (!user) { navigate("/auth", { state: { from: "/planos" } }); return; }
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
          <h3>{selected.title} · {formatBRL(selected[period])} por {period === "annual" ? "ano" : "mês"}</h3>
          {period === "annual" && staging && <label>Parcelas simuladas
            <select value={installments} onChange={e => setInstallments(Number(e.target.value))}>
              {Array.from({ length: 12 }, (_, i) => <option key={i} value={i+1}>{i+1}x de {formatBRL(Math.floor(selected.annual / (i+1)))}{selected.annual % (i+1) ? " · ajuste de centavos" : ""}</option>)}
            </select>
          </label>}
          <label>Código de indicação (opcional)
            <input value={code} onChange={e => { setCode(e.target.value); setSummary(""); }}
              pattern="[A-Za-z0-9_\-]{3,50}" maxLength={50} />
          </label>
          <button className="plans-button plans-button--dark" type="submit" disabled={busy || !!pending}>{!user ? "Entrar para assinar" : staging ? "Simular checkout" : "Continuar para pagamento"}</button>
          {pending && <button type="button" onClick={() => { setPending(null); setSummary("Confira se o pagamento foi concluído antes de tentar novamente."); }}>Parar de acompanhar</button>}
          <p role="status">{summary}</p>
        </form>}
      </div>
    </section>
  );
}
