import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { validPayment } from "../../../supabase/functions/classfy-asaas/modal";
import { PayerField } from "./PayerField";

it("limita e formata os campos de cobrança, indicando erros até a correção", () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const container = document.createElement("div");
  const root = createRoot(container);
  act(() => root.render(<form><PayerField name="cpf" /><PayerField name="phone" /><PayerField name="zip" /></form>));
  const inputs = Array.from(container.querySelectorAll("input"));
  const change = (input: HTMLInputElement, value: string) => act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  for (const [index, value] of ["11111111111111", "00912345678999", "0000000000"].entries()) {
    change(inputs[index], value);
    expect(inputs[index].validity.valid).toBe(false);
  }
  expect(container.querySelectorAll('[role="alert"]')).toHaveLength(3);
  change(inputs[0], "52998224725");
  change(inputs[1], "+55 (11) 91234-5678");
  change(inputs[2], "01001000999");
  expect(inputs.map(input => input.value)).toEqual(["529.982.247-25", "(11) 91234-5678", "01001-000"]);
  expect(container.querySelector("form")?.checkValidity()).toBe(true);
  change(inputs[0], "529.982.247-24");
  expect(inputs[0].validity.valid).toBe(false);
  act(() => root.unmount());
});

it("exige CEP para cartão e valida CPF e celular também no Pix", () => {
  const quote = { id: "test", subscriber_id: "test", plan: "standard", period: "monthly", price_cents: 990, installments: 1 } as const;
  const payer = { name: "Teste", cpfCnpj: "52998224725", phone: "11912345678" };
  const pix = { payer, postalCode: "", addressNumber: "" };
  const card = { holderName: "Teste", number: "4242424242424242", expiryMonth: "01", expiryYear: "2030", ccv: "123" };
  expect(validPayment(pix, quote)).toBe(true);
  expect(validPayment({ ...pix, card, addressNumber: "1" }, quote)).toBe(false);
  expect(validPayment({ ...pix, card, addressNumber: "1", postalCode: "01001000" }, quote)).toBe(true);
  expect(validPayment({ ...pix, payer: { ...payer, cpfCnpj: "52998224724" } }, quote)).toBe(false);
  expect(validPayment({ ...pix, payer: { ...payer, phone: "1131234567" } }, quote)).toBe(false);
});
