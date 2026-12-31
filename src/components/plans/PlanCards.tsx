import { useEffect, useState } from "react";
import { clearReferralClaim } from "@/lib/referrals/attribution";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Check, Minus } from "lucide-react";
import { deviceLimits, planBenefits, formatBRL, officialPlans, planTitle, type BillingPeriod, type OfficialPlan } from "@/config/officialPlans";
import { FounderBadge, FounderStar, PlanCrown } from "./PlanCrown";
import { SubscriptionConfirmation } from "./SubscriptionConfirmation";
import { PaymentModal } from "./PaymentModal";
import { startOfficialCheckout } from "@/lib/billing/officialCheckout";

export function PlanCards() {
  const staging = import.meta.env.MODE === "staging";
  const asaas = ["preview", "production"].includes(import.meta.env.MODE);
  const live = import.meta.env.MODE === "production";
  const { user, refreshProfile, profile, signOut } = useAuth();
  const navigate = useNavigate();
  const { hash } = useLocation();
  const existingAccess = live && !profile?.membership && profile?.plan && profile.plan !== "free" &&
    (!profile.plan_expires_at || Date.parse(profile.plan_expires_at) > Date.now());
  const [modal, setModal] = useState<OfficialPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [installments, setInstallments] = useState(1);
  const [showFounder, setShowFounder] = useState(false);
  const [period, setPeriod] = useState<BillingPeriod>("annual");
  const [selected, setSelected] = useState<OfficialPlan | null>(null);
  const [code, setCode] = useState("");
  const [summary, setSummary] = useState("");
  const [confirmation, setConfirmation] = useState<OfficialPlan | null>(null);
  const [pending, setPending] = useState<{ checkoutId: string; userId: string; automaticPix?: boolean } | null>(null);
  const [checkVersion, setCheckVersion] = useState(0);

  useEffect(() => {
    if (!live || !user) return;
    const saved = sessionStorage.getItem("classfy.pix." + user.id);
    if (!saved) return;
    const [checkoutId, expires] = saved.split(":");
    if (Number(expires) > Date.now()) setPending({ checkoutId, userId: user.id, automaticPix: true });
    else sessionStorage.removeItem("classfy.pix." + user.id);
  }, [live, user?.id]);

  useEffect(() => {
    if (!live || !user) return;
    const result = new URLSearchParams(window.location.search).get("checkout");
    if (result !== "returned" && result !== "canceled") return;
    const key = "classfy.checkout." + user.id;
    const checkoutId = sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    window.history.replaceState(window.history.state, "", "/planos");
    if (result === "canceled") setSummary("Checkout cancelado.");
    else if (checkoutId) {
      setPending({ checkoutId, userId: user.id });
      setSummary("Aguardando a confirmação do pagamento.");
    } else void refreshProfile();
  }, [live, user?.id, refreshProfile]);

  useEffect(() => {
    if (!pending || pending.userId !== user?.id) return;
    let stopped = false;
    let timer: number;
    const deadline = Date.now() + 5 * 60_000;
    let nextPixCheck = Date.now() + (checkVersion ? 0 : 8000);
    const check = async () => {
      const { data } = await supabase.from("classfy_memberships").select("checkout_id, plan")
        .eq("subscriber_id", pending.userId).eq("checkout_id", pending.checkoutId)
        .is("superseded_at", null).gt("paid_until", new Date().toISOString()).maybeSingle();
      if (stopped) return;
      if (data) {
        sessionStorage.removeItem("classfy.pix." + pending.userId);
        clearReferralClaim();
        setPending(null);
        setSelected(null);
        setModal(null);
        setSummary("");
        setConfirmation(officialPlans.find(item => item.id === (data.plan === "fundador" ? "standard" : data.plan)) ?? null);
        await refreshProfile();
      } else if (Date.now() < deadline) {
        if (pending.automaticPix && Date.now() >= nextPixCheck) {
          nextPixCheck = Date.now() + 20000;
          await supabase.functions.invoke("classfy-asaas", {
            body: { action: "confirm_pix", checkoutId: pending.checkoutId },
          });
        }
        if (!stopped) timer = window.setTimeout(check, 4000);
      } else {
        setSummary("A confirmação ainda está pendente. Atualize a página antes de tentar pagar novamente.");
        if (!pending.automaticPix) setPending(null);
      }
    };
    void check();
    return () => { stopped = true; window.clearTimeout(timer); };
  }, [pending, user?.id, checkVersion]);

  useEffect(() => {
    const [key, billing] = hash.slice(1).split("/");
    const offer = officialPlans.find(plan => plan.id === (key === "fundador" ? "standard" : key));
    if (offer && !profile?.membership && !existingAccess) {
      setPeriod(billing === "monthly" ? "monthly" : "annual");
      setSelected(offer);
    }
  }, [hash, profile?.membership, existingAccess]);

  const choose = (plan: OfficialPlan) => {
    if (asaas && pending) return;
    setSelected(plan);
    setSummary("");
    setCode("");
  };
  useEffect(() => {
    if (asaas && selected && user && !pending && !confirmation) setModal(selected);
    else if (selected) document.getElementById("plan-checkout")?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [selected, asaas, user?.id]);

  return (
    <section id="plans" className="plans-pricing" aria-labelledby="plans-pricing-title">
      <div className="plans-container">
        <div className="plans-section-heading plans-section-heading--center">
          <h2 id="plans-pricing-title">Um plano para cada jornada<span>.</span></h2>
          <p>{asaas ? "Anual no Pix à vista ou em até 10x no cartão." : "Plano anual em parcela única."} Plano mensal sem fidelidade.</p>
          <div className="plans-period" role="group" aria-label="Período de cobrança">
            <button disabled={busy || !!pending} aria-pressed={period === "monthly"} onClick={() => { setPeriod("monthly"); setSelected(null); setInstallments(1); setSummary(""); }}>Mensal</button>
            <button disabled={busy || !!pending} aria-pressed={period === "annual"} onClick={() => { setPeriod("annual"); setSelected(null); setSummary(""); }}>Anual</button>
          </div>
        </div>
        <div className="plans-pricing__grid">
          {officialPlans.map((plan, index) => {
            const standard = plan.id === "standard";
            const premium = plan.id === "premium";
            const currentPlan = profile?.membership?.plan ?? (existingAccess ? profile?.plan : "free");
            const current = currentPlan === plan.id || (standard && currentPlan === "fundador") || (plan.id === "plus" && currentPlan === "pro");
            const devices = deviceLimits[index];
            const features = [
              { text: `Acesso em ${devices} ${devices === 1 ? "dispositivo" : "dispositivos"}`, included: true },
              ...planBenefits.map(({ title, minimum }) => ({ text: title, included: index + 1 >= minimum })),
            ];
            return (
              <article key={plan.id} className={`plans-price-card plans-price-card--${plan.id}`}>
                <div className="plans-price-card__head">
                  <span className="plans-price-card__icon"><PlanCrown plan={plan.id} size={24} /></span>
                  <h3>{plan.title}</h3>
                  {standard && <button type="button" className="plans-founder" aria-expanded={showFounder}
                    aria-controls="founder-note" onClick={() => setShowFounder(!showFounder)}>
                    <FounderStar size={17} decorative /> Fundador
                  </button>}
                  {standard && <p id="founder-note" hidden={!showFounder}>Você recebe a estrela de Fundador ao assinar esta oferta. Ela acompanha a troca de plano e sai quando você cancela.</p>}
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
                <button type="button" id={"choose-" + plan.id} disabled={busy || !!pending || !!existingAccess || (!!profile?.membership && !current)}
                  className={`plans-button plans-button--${premium ? "red" : "dark"}`}
                  onClick={() => current ? document.getElementById("plan-checkout")?.scrollIntoView({ block: "center" }) : choose(plan)}>
                  {current ? existingAccess ? "Seu plano" : "Gerenciar assinatura" : "Escolher " + plan.title}
                </button>
              </article>
            );
          })}
        </div>
        {period === "annual" && <p className="plans-pricing__note">2 meses grátis no anual.</p>}
        {existingAccess && <div className="plans-checkout plans-price-card">
          <p>Seu acesso {planTitle(profile?.plan)} está ativo{profile?.plan_expires_at ? " até " + new Date(profile.plan_expires_at).toLocaleDateString("pt-BR") : ""}.</p>
          <p>Para alterar o plano, fale com o suporte em <a href="/conta">Conta</a>.</p>
        </div>}
        {profile?.membership && <div id="plan-checkout" className="plans-checkout plans-price-card">
          <p>Seu plano {planTitle(profile.membership.plan)} {profile.badges?.includes("fundador") && <FounderBadge />} está ativo até {new Date(profile.membership.paid_until).toLocaleDateString("pt-BR")}.</p>
          {profile.membership.subscription_id.startsWith("asaas:") && !profile.membership.subscription_id.startsWith("asaas:pix:") && !profile.membership.subscription_id.startsWith("asaas:sub_") ? <p>Plano anual sem renovação automática.</p> : profile.membership.canceled_at ? <p>Renovação cancelada. O acesso continua até o vencimento.</p> :
            <button className="plans-button plans-button--dark" disabled={busy} onClick={async () => {
              setBusy(true);
              const { error } = await supabase.functions.invoke(asaas && profile.membership?.subscription_id.startsWith("asaas:") ? "classfy-asaas" : "classfy-cancel", { body: { action: "cancel" } });
              if (error) setSummary("Não foi possível cancelar.");
              else await refreshProfile();
              setBusy(false);
            }}>Cancelar renovação</button>}
        </div>}
        {confirmation && user && <SubscriptionConfirmation plan={confirmation}
          founder={profile?.badges?.includes("fundador") ?? false}
          close={() => setConfirmation(null)} />}
        {asaas && modal && user && <PaymentModal plan={modal} period={period} email={user.email ?? ""}
          changePeriod={setPeriod} switchAccount={signOut}
          close={() => { setModal(null); setSelected(null); }}

          checkPayment={() => setCheckVersion(n => n + 1)}
          pending={(checkoutId, automaticPix) => {
            if (live && automaticPix) sessionStorage.setItem("classfy.pix." + user.id, checkoutId + ":" + (Date.now() + 3600000));
            setPending({ checkoutId, userId: user.id, automaticPix: live && automaticPix });
          }} />}
        {asaas && !modal && pending && <div role="status">
          <p>Conferindo o pagamento. Se você já pagou, não pague novamente.</p>
          <button type="button" onClick={() => setCheckVersion(n => n + 1)}>Verificar pagamento</button>
        </div>}
        {selected && (!asaas || !user) && !existingAccess && !profile?.membership && <form id="plan-checkout" className="plans-checkout plans-price-card" onSubmit={event => {
          event.preventDefault();
          if (!user) { navigate("/auth", { state: { from: "/planos#" + selected.id + "/" + period } }); return; }
          if (busy || pending) return;
          setBusy(true);
          void startOfficialCheckout(selected, period, installments, code).then(async result => {
            if (result.url) {
              sessionStorage.setItem("classfy.checkout." + user.id, result.checkoutId);
              window.location.assign(result.url);
              return;
            }
            await refreshProfile();
            setSummary(`Assinatura simulada de ${selected.title} confirmada. Acesso até ${new Date(result.paid_until).toLocaleDateString("pt-BR")}.`);
          }).catch(error => { setSummary(error.message); }).finally(() => setBusy(false));
        }}>
          {staging && <p>Homologação local · Simulação sem cobrança</p>}
          <h3>{selected.title} {selected.id === "standard" && <FounderBadge />} · {formatBRL(selected[period])} por {period === "annual" ? "ano" : "mês"}</h3>
          {period === "annual" && <p>12 meses pelo preço de 10. Você economiza {formatBRL(selected.monthly * 2)}.</p>}
          {selected.id === "standard" && <p>A estrela de Fundador aparece no seu perfil após o pagamento. Você mantém o selo ao trocar de plano e perde ao cancelar.</p>}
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
