import { useState, type FormEvent } from "react";
import { Check, Copy, CreditCard, QrCode } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { formatBRL, type OfficialPlan, type BillingPeriod } from "@/config/officialPlans";
import { startOfficialCheckout } from "@/lib/billing/officialCheckout";
import { FounderBadge, PlanCrown } from "./PlanCrown";

type Props = {
  plan: OfficialPlan;
  period: BillingPeriod;
  close: () => void;
  pending: (checkoutId: string) => void;
  confirmed: boolean;
};

export function PaymentModal({ plan, period, close, pending, confirmed }: Props) {
  const annual = period === "annual";
  const [pix, setPix] = useState(false);
  const [count, setCount] = useState(1);
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [qr, setQr] = useState<{ image: string; payload: string }>();
  const [message, setMessage] = useState("");
  const price = formatBRL(plan[period]);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || submitted) return;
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
      const result = await startOfficialCheckout(plan, period, pix ? 1 : count, value("code"), {
        payer, card, postalCode: digits("zip"), addressNumber: value("address"),
      });
      form.reset();
      setSubmitted(true);
      setQr(result.qr);
      pending(result.checkoutId);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Confira os dados do pagamento.");
    } finally {
      setBusy(false);
    }
  };
  return <Dialog open onOpenChange={open => { if (!open && !busy) close(); }}>
    <DialogContent className="plans-checkout plans-price-card classfy-payment" onEscapeKeyDown={e => { if (busy) e.preventDefault(); }}>
      <DialogTitle><PlanCrown plan={plan.id} size={23} /> {plan.title} {plan.id === "standard" && <FounderBadge />}</DialogTitle>
      <DialogDescription>{price} por {annual ? "ano" : "mês"} · {annual ? "2 meses grátis" : "Sem fidelidade"}</DialogDescription>
      {confirmed ? <p role="status"><Check /> Assinatura confirmada.</p> : submitted ? <>
        {qr && <>
          <p>Escaneie o QR Code no banco{annual ? "." : " e autorize os pagamentos mensais."}</p>
          <img src={"data:image/png;base64," + qr.image} alt="QR Code do Pix" width="216" height="216" />
          <button type="button" className="plans-button plans-button--dark" onClick={() => {
            void navigator.clipboard.writeText(qr.payload).then(() => setMessage("Código copiado."), () => setMessage("Selecione o código abaixo para copiar."));
          }}><Copy size={17} /> Copiar código Pix</button>
          <input readOnly aria-label="Pix Copia e Cola" value={qr.payload} onFocus={e => e.target.select()} />
        </>}
        <p role="status">Aguardando confirmação do Asaas.</p>
      </> : <form onSubmit={submit} autoComplete="off">
        <div className="payment-methods">
          <button type="button" disabled={busy} aria-pressed={!pix} onClick={() => setPix(false)}><CreditCard /> Cartão</button>
          <button type="button" disabled={busy} aria-pressed={pix} onClick={() => setPix(true)}><QrCode /> {annual ? "Pix" : "Pix Automático"}</button>
        </div>
        <label>Nome completo<input name="name" required maxLength={100} autoComplete="name" /></label>
        <div><label>CPF<input name="cpf" inputMode="numeric" required pattern="[0-9.\-]{11,14}" /></label>
          <label>Celular<input name="phone" inputMode="tel" required pattern="[0-9() \-]{10,16}" /></label></div>
        {!pix && <>
          <label>Número do cartão<input name="number" inputMode="numeric" required pattern="[0-9 ]{13,23}" autoComplete="cc-number" /></label>
          <div><label>Validade (MM/AA)<input name="expiry" required inputMode="numeric" pattern="(0[1-9]|1[0-2])/?[0-9]{2}" autoComplete="cc-exp" /></label>
            <label>CVV<input name="ccv" type="password" required pattern="[0-9]{3,4}" inputMode="numeric" autoComplete="cc-csc" /></label></div>
          <div><label>CEP<input name="zip" required inputMode="numeric" pattern="[0-9\-]{8,9}" /></label>
            <label>Número<input name="address" required maxLength={16} /></label></div>
          {annual && <label>Parcelas<select value={count} onChange={e => setCount(Number(e.target.value))}>
            {Array.from({ length: 10 }, (_, i) => <option key={i} value={i+1}>{i+1}x de {formatBRL(Math.floor(plan.annual / (i+1)))}{plan.annual % (i+1) ? " · ajuste de centavos" : ""}</option>)}
          </select></label>}
        </>}
        <label>Código de indicação (opcional)<input name="code" pattern="[A-Za-z0-9_\-]{3,50}" maxLength={50} /></label>
        {!annual && <p>{pix ? "Autorize o Pix Automático no seu banco." : "Renovação mensal no cartão."} Cobrança de {price} por mês.</p>}
        <button disabled={busy} className={`plans-button plans-button--${plan.id === "premium" ? "red" : plan.id === "plus" ? "yellow" : "dark"}`}>
          {busy ? "Processando…" : pix ? "Gerar QR Code" : "Pagar " + price}
        </button>
      </form>}
      {message && <p role="status">{message}</p>}
    </DialogContent>
  </Dialog>;
}
