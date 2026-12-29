import { PDFDocument, rgb, StandardFonts } from "npm:pdf-lib@1.17.1";
import { encodeBase64 } from "jsr:@std/encoding@1.0.10/base64";
import { APP_URL, FROM_EMAIL } from "../_shared/email-template.ts";
import type { Checkout } from "../_shared/classfy-billing.ts";

export interface BillingMail {
  invoiceId: string;
  activation: boolean;
  plan: Checkout["plan"];
  period: Checkout["period"];
  cents: number;
  installments: number;
  pix: boolean;
  paid: string;
  start: string;
  end: string;
  email: string;
  name: string;
  test?: boolean;
}

const date = (value: string) =>
  new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
  }).format(new Date(value));
const currency = (cents: number) =>
  (cents / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
const escape = (value: string) =>
  value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(
    ">",
    "&gt;",
  );
const ink = rgb(.09, .10, .12);
const muted = rgb(.36, .38, .42);
const pink = rgb(242 / 255, 75 / 255, 98 / 255);

async function documentFor(
  kind: "Fatura" | "Recibo",
  fields: [string, string][],
  total: string,
  test: boolean,
  issuedAt: string,
) {
  const pdf = await PDFDocument.create();
  // Identical webhook retries must produce identical PDF bytes.
  pdf.setCreationDate(new Date(issuedAt));
  pdf.setModificationDate(new Date(issuedAt));
  pdf.setTitle(kind + " | Classfy");
  const page = pdf.addPage([595, 842]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  // The original Classfy icon uses a 1200 x 900 viewBox.
  page.drawSvgPath(
    "M278 0 H922 Q1200 0 1200 278 V622 Q1200 900 922 900 H278 Q0 900 0 622 V278 Q0 0 278 0 Z",
    { x: 44, y: 798, scale: .03, color: pink },
  );
  page.drawSvgPath(
    "M 286 382 C 309 372 334 389 395 431 C 540 532 648 566 910 486 C 930 479 934 490 918 504 C 795 617 608 723 441 720 C 284 716 225 648 207 555 C 191 469 219 401 265 385 C 274 382 280 380 286 382 Z",
    { x: 44, y: 798, scale: .03, color: rgb(1, 1, 1) },
  );
  page.drawText("Classfy", { x: 90, y: 775, size: 22, font: bold, color: ink });
  page.drawText(test ? "TESTE - SEM VALOR" : "PAGO", {
    x: 415,
    y: 779,
    size: 12,
    font: bold,
    color: pink,
  });
  page.drawText(kind, { x: 44, y: 704, size: 30, font: bold, color: ink });
  page.drawText(total, { x: 44, y: 654, size: 32, font: bold, color: ink });
  let y = 599;
  for (const [label, value] of fields) {
    page.drawLine({
      start: { x: 44, y: y + 23 },
      end: { x: 551, y: y + 23 },
      thickness: .6,
      color: rgb(.88, .89, .9),
    });
    page.drawText(label, { x: 44, y, size: 11, font: regular, color: muted });
    // Keep names and addresses in the value column, including non-WinAnsi names.
    const safe = [...value].map((ch) => {
      try {
        regular.encodeText(ch);
        return ch;
      } catch {
        return "?";
      }
    }).join("");
    let line = "";
    for (const ch of safe) {
      if (regular.widthOfTextAtSize(line + ch, 11) > 325) {
        page.drawText(line, { x: 226, y, size: 11, font: regular, color: ink });
        y -= 14;
        line = "";
      }
      line += ch;
    }
    page.drawText(line, { x: 226, y, size: 11, font: regular, color: ink });
    y -= 36;
  }
  page.drawText(
    "Classfy   •   classfy.com.br   •   Documento comercial, sem valor fiscal.",
    { x: 44, y: 46, size: 10, font: regular, color: muted },
  );
  return encodeBase64(await pdf.save());
}

export async function billingEmail(data: BillingMail) {
  const plan = data.plan === "plus"
    ? "Pro"
    : data.plan === "premium"
    ? "Premium"
    : "Standard";
  const title = plan + (data.period === "monthly" ? " mensal" : " anual");
  const amount = currency(data.cents);
  const period = date(data.start) + " a " + date(data.end);
  const method = data.pix
    ? (data.period === "monthly" ? "Pix Automático" : "Pix")
    : "Cartão de crédito" +
      (data.installments > 1 ? " em " + data.installments + "x" : "");
  const ref = data.invoiceId.replace(/^asaas:/, "");
  const fields: [string, string][] = [
    ["Referência", ref],
    ["Emissor", "Classfy"],
    ["Cliente", data.name],
    ["E-mail", data.email],
    ["Assinatura", title],
    ["Período de acesso", period],
    ["Pagamento", method],
    ["Data do pagamento", date(data.paid)],
    ["Total pago", amount],
    ["Saldo a pagar", "R$ 0,00"],
  ];
  const subject = (data.test ? "[TESTE] " : "") +
    (data.activation
      ? "Pagamento confirmado • Classfy " + plan + " ativado"
      : "Renovação confirmada • Classfy " + plan);
  const text = data.activation
    ? "Seu plano " + plan + " está ativo."
    : "Seu plano " + plan + " foi renovado.";
  const html =
    `<div style="background:#f5f5f6;padding:24px 12px;font:16px/1.5 Arial,sans-serif;color:#17191d">
  <div style="max-width:540px;margin:auto;background:white;padding:28px;border:1px solid #dedfe3;border-radius:22px">
  <strong style="font-size:24px;letter-spacing:-1px">Classfy<span style="color:#f24b62">.</span></strong>
  ${data.test ? "<p>Simulação sem cobrança ou alteração de plano.</p>" : ""}
  <h1 style="font-size:24px;line-height:1.25">Pagamento confirmado</h1>
  <p>${text}</p><strong style="font-size:34px">${amount}</strong>
  <table style="width:100%;font-size:15px;line-height:2"><tr><td>Plano</td><td align="right">${title}</td></tr>
  <tr><td>Pagamento</td><td align="right">${method}</td></tr><tr><td>Acesso</td><td align="right">${period}</td></tr>
  ${
      data.period === "monthly"
        ? '<tr><td>Próxima cobrança prevista</td><td align="right">' +
          date(data.end) + "</td></tr>"
        : ""
    }</table>
  <p>Seu ${
      data.activation
        ? "recibo e sua fatura estão anexados"
        : "recibo está anexado"
    } em PDF.</p>
  <a href="${APP_URL}" style="display:inline-block;background:#202125;color:white;padding:14px 24px;border-radius:12px;text-decoration:none">Acessar a Classfy</a>
  <p style="font-size:12px;color:#60636f">Referência ${
      escape(ref)
    }</p></div></div>`;
  const kinds = data.activation
    ? ["Fatura", "Recibo"] as const
    : ["Recibo"] as const;
  const attachments = await Promise.all(kinds.map(async (kind) => ({
    filename: kind + "-Classfy-" + ref + ".pdf",
    content: await documentFor(kind, fields, amount, !!data.test, data.start),
  })));
  return { from: FROM_EMAIL, to: [data.email], subject, html, attachments };
}

export async function sendBillingMail(data: BillingMail, key: string) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    signal: AbortSignal.timeout(8000),
    headers: {
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
      "Idempotency-Key": "classfy-billing/" + data.invoiceId,
    },
    body: JSON.stringify(await billingEmail(data)),
  });
  if (!response.ok) throw new Error("resend_" + response.status);
  const { id } = await response.json();
  if (!id) throw new Error("missing_delivery_id");
  return id as string;
}
