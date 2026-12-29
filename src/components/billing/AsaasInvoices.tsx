import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { formatBRL } from "@/config/officialPlans";

type Invoice = { paid_at: string; gross_cents: number; period_end: string };

export function AsaasInvoices({ subscriptionId }: { subscriptionId: string }) {
  const [rows, setRows] = useState<Invoice[]>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    setRows(undefined);
    setFailed(false);
    void supabase.from("classfy_invoices").select("paid_at,gross_cents,period_end")
      .eq("subscription_id", subscriptionId).order("paid_at", { ascending: false })
      .then(({ data, error }) => {
        if (current) { setRows(data ?? []); setFailed(!!error); }
      });
    return () => { current = false; };
  }, [subscriptionId]);
  const date = (value: string) => new Date(value).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  return <section>
    <h2>Pagamentos pelo Asaas</h2>
    {failed ? <p role="alert">Não foi possível consultar os pagamentos.</p> :
      !rows ? <p>Carregando pagamentos…</p> :
      rows.length === 0 ? <p>Nenhum pagamento registrado.</p> :
      rows.map(row => <p key={row.paid_at}>{date(row.paid_at)} · {formatBRL(row.gross_cents)} · Acesso até {date(row.period_end)}</p>)}
  </section>;
}
