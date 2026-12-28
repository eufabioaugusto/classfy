import { describe, expect, it, vi } from "vitest";
import { isStripeTestCheckout } from "./officialCheckout";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

describe("Checkout Stripe de teste", () => {
  it.each(["c", "g"])("aceita o formato /%s/pay do Stripe", path => {
    expect(isStripeTestCheckout(`https://checkout.stripe.com/${path}/pay/cs_test_123abc#fixture`)).toBe(true);
  });

  it.each([
    "https://checkout.stripe.com/g/pay/cs_live_123",
    "https://checkout.stripe.com.evil.invalid/g/pay/cs_test_123",
    "https://checkout.stripe.com/c/pay/cs_test_123/other",
    "https://fake.invalid@checkout.stripe.com/c/pay/cs_test_123",
  ])("recusa URL fora do escopo de teste", url => {
    expect(isStripeTestCheckout(url)).toBe(false);
  });
});
