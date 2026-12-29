import { describe, expect, it, vi } from "vitest";
import { isAsaasSandboxCheckout, isStripeCheckout } from "./officialCheckout";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

describe("Checkout Stripe de teste", () => {
  it.each(["c", "g"])("aceita o formato /%s/pay do Stripe", path => {
    expect(isStripeCheckout(`https://checkout.stripe.com/${path}/pay/cs_test_123abc#fixture`, false)).toBe(true);
  });

  it("separa sessões reais das sessões de teste", () => {
    expect(isStripeCheckout("https://checkout.stripe.com/c/pay/cs_live_123", true)).toBe(true);
    expect(isStripeCheckout("https://checkout.stripe.com/c/pay/cs_test_123", true)).toBe(false);
    expect(isStripeCheckout("https://checkout.stripe.com.evil.invalid/c/pay/cs_live_123", true)).toBe(false);
  });

  it.each([
    "https://checkout.stripe.com/g/pay/cs_live_123",
    "https://checkout.stripe.com.evil.invalid/g/pay/cs_test_123",
    "https://checkout.stripe.com/c/pay/cs_test_123/other",
    "https://fake.invalid@checkout.stripe.com/c/pay/cs_test_123",
  ])("recusa URL fora do escopo de teste", url => {
    expect(isStripeCheckout(url, false)).toBe(false);
  });
});

describe("Checkout Asaas do Preview", () => {
  const url = "https://sandbox.asaas.com/000/checkoutSession/show/8906ee15-5574-429a-be20-5e2137a8693a";
  it("aceita apenas a sessão do sandbox", () => {
    expect(isAsaasSandboxCheckout(url)).toBe(true);
    for (const invalid of [url.replace("sandbox.", ""), url.replace("asaas.com", "asaas.com.invalid"), url + "?next=other"]) {
      expect(isAsaasSandboxCheckout(invalid)).toBe(false);
    }
  });
});
