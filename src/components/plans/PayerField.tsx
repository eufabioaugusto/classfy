import { useState, type ChangeEvent } from "react";
import { validCep, validCpf, validMobile } from "../../../supabase/functions/_shared/classfy-payer";

const fields = {
  cpf: { label: "CPF", mask: "000.000.000-00", valid: validCpf, error: "Informe um CPF válido." },
  phone: { label: "Celular", mask: "(00) 00000-0000", valid: validMobile, error: "Informe um celular com DDD e 9 dígitos." },
  zip: { label: "CEP", mask: "00000-000", valid: validCep, error: "Informe um CEP válido com 8 dígitos." },
};

export function PayerField({ name }: { name: keyof typeof fields }) {
  const { label, mask, valid, error } = fields[name];
  const [invalid, setInvalid] = useState(false);
  const limit = mask.replace(/\D/g, "").length;

  function change(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const raw = input.value;
    const position = input.selectionStart ?? raw.length;
    const country = name === "phone" && /^\s*\+55/.test(raw);
    const digits = raw.replace(/\D/g, "").slice(country ? 2 : 0, limit + (country ? 2 : 0));
    const before = raw.slice(0, position).replace(/\D/g, "").length - (country ? 2 : 0);
    let formatted = "";
    let cursor = 0;
    let index = 0;
    for (const symbol of mask) {
      if (index === digits.length) break;
      formatted += symbol === "0" ? digits[index++] : symbol;
      if (index <= before) cursor = formatted.length;
    }
    input.value = formatted;
    input.setSelectionRange(cursor, cursor);
    input.setCustomValidity(valid(digits) ? "" : error);
    setInvalid(digits.length === limit && !valid(digits));
  }

  return <label>
    {label}
    <input name={name} required inputMode="numeric" placeholder={mask} maxLength={mask.length}
      autoComplete={name === "zip" ? "postal-code" : name === "phone" ? "tel-national" : "off"}
      aria-invalid={invalid} aria-describedby={invalid ? name + "-error" : undefined}
      onChange={change} onBlur={event => setInvalid(!event.currentTarget.validity.valid)}
      onInvalid={() => setInvalid(true)} />
    {invalid && <span id={name + "-error"} role="alert">{error}</span>}
  </label>;
}
