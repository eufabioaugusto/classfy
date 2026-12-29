import { useEffect, useState, type FormEvent } from "react";
import { Check, Copy, CreditCard, QrCode, LockKeyhole, Clock3, Info, ChevronDown } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { formatBRL, type OfficialPlan, type BillingPeriod } from "@/config/officialPlans";
import { startOfficialCheckout } from "@/lib/billing/officialCheckout";
import { PayerField } from "./PayerField";
import { FounderBadge, PlanCrown } from "./PlanCrown";

type Props = {
  plan: OfficialPlan;
  period: BillingPeriod;
  email: string;
  changePeriod: (period: BillingPeriod) => void;
  switchAccount: () => Promise<void>;
  close: () => void;
  pending: (checkoutId: string, automaticPix: boolean) => void;
  checkPayment: () => void;
  confirmed: boolean;
};

export function PaymentModal({ plan, period, email, changePeriod, switchAccount, close, pending, checkPayment, confirmed }: Props) {
  const annual = period === "annual";
  const [accepted, setAccepted] = useState(false);
  const [pix, setPix] = useState(false);
  const [count, setCount] = useState(1);
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [qr, setQr] = useState<{ image: string; payload: string; expiresAt: string }>();
  const [message, setMessage] = useState("");
  const price = formatBRL(plan[period]);
  const installments = annual && !pix ? count : 1;
  const next = new Date(new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }) + "T12:00:00");
  const day = next.getDate();
  next.setDate(1);
  next.setMonth(next.getMonth() + 1);
  next.setDate(Math.min(day, new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate()));
  const renewal = next.toLocaleDateString("pt-BR", { dateStyle: "long" });
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || submitted || !accepted) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const value = (name: string) => String(fields.get(name) ?? "").trim();
    const digits = (name: string) => value(name).replace(/\D/g, "");
    const payer = { name: value("name"), cpfCnpj: digits("cpf"), phone: digits("phone") };
    const card = pix ? undefined : {
      holderName: payer.name, number: digits("number"), expiryMonth: digits("expiry").slice(0, 2),
      expiryYear: "20" + digits("expiry").slice(2), ccv: digits("ccv"),
    };
    setBusy(true);
    setMessage("");
    try {
      const result = await startOfficialCheckout(plan, period, installments, value("code"), {
        payer, card, postalCode: digits("zip"), addressNumber: value("address"),
      });
      form.reset();
      setSubmitted(true);
      setQr(result.qr);
      pending(result.checkoutId, pix && !annual);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Confira os dados do pagamento.");
    } finally {
      setBusy(false);
    }
  };
  return <Dialog open onOpenChange={open => { if (!open && !busy) close(); }}>
    <DialogContent className="classfy-payment" onEscapeKeyDown={e => { if (busy) e.preventDefault(); }}>
      <header>
        <img src="/brand/classfy-simbolo-vermelho.svg" alt="Classfy" width="34" height="28" />
        <span>{email}</span>
        {!submitted && <button type="button" disabled={busy} onClick={() => void switchAccount()}>Trocar conta</button>}
      </header>
      <DialogTitle>{confirmed ? "Assinatura confirmada" : submitted ? "Pagamento" : "Configure seu plano"}</DialogTitle>
      <DialogDescription className="sr-only">{plan.title} · {price} por {annual ? "ano" : "mês"}</DialogDescription>
      {confirmed ? <p role="status"><Check /> Seu acesso ao {plan.title} está liberado. {plan.id === "standard" && <FounderBadge />} Atualizando seu perfil…</p> : submitted ? <div className="payment-result">
        <strong>{plan.title} · {price}</strong>
        {qr && <PixResult qr={qr} annual={annual} />}
        <p role="status">Se você já pagou, não pague novamente. Estamos verificando o pagamento.</p>
        <button type="button" className="plans-button plans-button--dark" onClick={checkPayment}>Já paguei · Verificar pagamento</button>
      </div> : <form onSubmit={submit} autoComplete="off">
        <div className="payment-fields">
          <div className="payment-period" role="group" aria-label="Período de cobrança">
            {(["monthly", "annual"] as const).map(option => <button key={option} type="button" disabled={busy}
              aria-pressed={period === option} onClick={() => {
                if (period !== option) { changePeriod(option); setCount(1); setAccepted(false); setMessage(""); }
              }}>
              <span>{plan.title} {option === "annual" ? "anual" : "mensal"}</span>
              <strong>{formatBRL(plan[option])}</strong>
              <small>{option === "annual" ? "2 meses grátis" : "Sem fidelidade"}</small>
            </button>)}
          </div>
          <h3>Informações de cobrança</h3>
          <label>Nome completo<input name="name" required maxLength={100} autoComplete="name" /></label>
          <div className="payment-pair">
            <PayerField name="cpf" />
            <PayerField name="phone" />
          </div>
          {!pix && <div className="payment-pair">
            <PayerField name="zip" />
            <label>Número do endereço<input name="address" required maxLength={16} /></label>
          </div>}
          <h3>Forma de pagamento</h3>
          <div className="payment-methods" role="group" aria-label="Forma de pagamento">
            <button type="button" disabled={busy} aria-pressed={!pix} onClick={() => { setPix(false); setAccepted(false); setMessage(""); }}><CreditCard /> Cartão</button>
            <button type="button" disabled={busy} aria-pressed={pix} onClick={() => { setPix(true); setAccepted(false); setMessage(""); }}><QrCode /> {annual ? "Pix" : "Pix Automático"}</button>
          </div>
          {pix ? <p>O QR Code e o Pix Copia e Cola serão exibidos aqui. {annual ? "Pague à vista no seu banco." : "Autorize a renovação mensal pelo seu banco."}</p> : <>
            <label>Número do cartão
              <span className="payment-number">
                <input name="number" inputMode="numeric" required pattern="[0-9 ]{13,23}" placeholder="1234 1234 1234 1234" autoComplete="cc-number"
                  onChange={event => { event.target.value = event.target.value.replace(/\D/g, "").slice(0, 19).replace(/(.{4})(?=.)/g, "$1 "); }} />
                <span className="payment-brands" aria-label="Visa, Mastercard e Elo">
                  <b>VISA</b><i role="img" aria-label="Mastercard" /><b>elo</b>
                </span>
              </span>
            </label>
            <div className="payment-pair">
              <label>Validade<input name="expiry" required inputMode="numeric" placeholder="MM / AA" pattern="(0[1-9]|1[0-2])/?[0-9]{2}" autoComplete="cc-exp"
                onChange={event => { event.target.value = event.target.value.replace(/\D/g, "").slice(0, 4).replace(/^(..)(.+)/, "$1/$2"); }} /></label>
              <label>Código de segurança<input name="ccv" type="password" placeholder="CVV" required pattern="[0-9]{3,4}" maxLength={4} inputMode="numeric" autoComplete="cc-csc" /></label>
            </div>
            {annual && <label>Parcelas<select value={count} onChange={e => { setCount(Number(e.target.value)); setAccepted(false); }}>
              {Array.from({ length: 10 }, (_, i) => <option key={i} value={i+1}>{i+1}x de {formatBRL(Math.floor(plan.annual / (i+1)))}{plan.annual % (i+1) ? " · ajuste de centavos" : ""}</option>)}
            </select></label>}
          </>}
          <details><summary><ChevronDown size={16} /> Código de indicação</summary>
            <input aria-label="Código de indicação" name="code" pattern="[A-Za-z0-9_\-]{3,50}" maxLength={50} />
          </details>
        </div>
        <aside className="payment-summary">
          <h3><PlanCrown plan={plan.id} size={24} /> Plano {plan.title} {plan.id === "standard" && <FounderBadge />}</h3>
          <dl>
            <div><dt>{plan.title} {annual ? "· 12 meses" : "mensal"}</dt><dd>{formatBRL(annual ? plan.monthly * 12 : plan.monthly)}</dd></div>
            {annual && <div><dt>2 meses grátis</dt><dd>− {formatBRL(plan.monthly * 2)}</dd></div>}
            <div><dt>Subtotal</dt><dd>{price}</dd></div>
            <div><dt>Pagamento</dt><dd>{pix ? (annual ? "Pix à vista" : "Pix Automático") : installments > 1 ? installments + "x de " + formatBRL(Math.floor(plan.annual / installments)) : "Cartão"}</dd></div>
            <div className="payment-total"><dt>{installments > 1 ? "Total da compra" : "Total a pagar hoje"}</dt><dd>{price}</dd></div>
          </dl>
          <div className="payment-notice"><Info size={19} />
            <p>{annual ? "Você terá 12 meses de acesso. A renovação anual depende de uma nova compra." :
              <>Renovação mensal de {price}. Próxima cobrança prevista para {renewal}. Cancele quando quiser.</>}</p>
          </div>
          <label className="payment-consent">
            <input type="checkbox" required checked={accepted} onChange={e => setAccepted(e.target.checked)} />
            <span>Concordo com os <a href="/termos" target="_blank" rel="noopener noreferrer">termos da Classfy</a> e autorizo {annual ? "a cobrança de " + price : "a cobrança de " + price + " por mês até o cancelamento"}.</span>
          </label>
          <button disabled={busy || !accepted} className="plans-button plans-button--dark">
            {busy ? "Processando…" : pix ? "Gerar QR Code" : "Assinar por " + price}
          </button>
          <p className="payment-security"><LockKeyhole size={15} /> Pagamento processado pelo Asaas</p>
          {message && <p role="alert">{message}</p>}
        </aside>
      </form>}
    </DialogContent>
  </Dialog>;
}

function PixResult({ qr, annual }: { qr: { image: string; payload: string; expiresAt: string }; annual: boolean }) {
  const expires = qr.expiresAt ? Date.parse(qr.expiresAt.replace(" ", "T") + "-03:00") : NaN;
  const [now, setNow] = useState(Date.now);
  const [copy, setCopy] = useState("");
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const seconds = Math.ceil((expires - now) / 1000);
  if (seconds <= 0) return <p role="status">QR Code expirado. Confira o pagamento antes de gerar outro.</p>;
  const time = seconds > 86400 ? new Date(expires).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }) :
    [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(n => String(n).padStart(2, "0")).join(":");
  return <>
    <p>Escaneie o QR Code no banco{annual ? "." : " e autorize os pagamentos mensais."}</p>
    <img src={"data:image/png;base64," + qr.image} alt="QR Code do Pix" width="216" height="216" />
    {Number.isFinite(seconds) && <p><Clock3 size={16} /> {seconds > 86400 ? "Válido até" : "Expira em"} {time}</p>}
    <button type="button" className="plans-button plans-button--dark" onClick={() => {
      void navigator.clipboard.writeText(qr.payload).then(() => setCopy("Código copiado."), () => setCopy("Selecione o código abaixo para copiar."));
    }}><Copy size={17} /> Copiar código Pix</button>
    <input readOnly aria-label="Pix Copia e Cola" value={qr.payload} onFocus={e => e.target.select()} />
    {copy && <p role="status">{copy}</p>}
  </>;
}
