import { describe, expect, it } from "vitest";
import { evaluateContentEntitlement } from "./contentEntitlement";
import { founderOffer, includesTier, minimumPlan, officialPlans, planTitle } from "@/config/officialPlans";

describe("oferta de lançamento", () => {
  it("usa os mesmos níveis do Standard para os dois preços", () => {
    expect(officialPlans.map(plan => plan.id)).toEqual(["standard", "plus", "premium"]);
    expect(planTitle(founderOffer.id)).toBe("Standard");
    expect(planTitle("plus")).toBe("Pro");
    expect(minimumPlan("pro", "fundador")).toBe("standard");
    expect(minimumPlan("pro")).toBe("standard");
    for (const plan of officialPlans) {
      expect(includesTier(founderOffer.id, plan.id)).toBe(includesTier("standard", plan.id));
    }
    expect(includesTier("fundador", "standard")).toBe(true);
    expect(includesTier("fundador", "plus")).toBe(false);
    expect(includesTier("free", "standard")).toBe(false);
  });
});

describe("controle de acesso a conteúdo", () => {
  it("bloqueia conteúdo Pro para conta Free", () => {
    expect(
      evaluateContentEntitlement({
        visibility: "pro",
        userPlan: "free",
        isAuthenticated: true,
      }),
    ).toEqual({
      hasAccess: false,
      reason: "plan",
      requiredPlan: "pro",
    });
  });

  it("faz o admin respeitar o plano no consumo normal", () => {
    expect(
      evaluateContentEntitlement({
        visibility: "premium",
        userPlan: "free",
        isAuthenticated: true,
        isAdmin: true,
      }).hasAccess,
    ).toBe(false);
  });

  it("mantém o acesso administrativo na moderação", () => {
    expect(
      evaluateContentEntitlement({
        visibility: "premium",
        userPlan: "free",
        isAuthenticated: true,
        isAdmin: true,
        isModerationPreview: true,
      }).hasAccess,
    ).toBe(true);
  });

  it("libera conteúdo pago somente após a compra", () => {
    const base = {
      visibility: "paid" as const,
      userPlan: "premium",
      isAuthenticated: true,
    };

    expect(evaluateContentEntitlement(base).reason).toBe("purchase");
    expect(
      evaluateContentEntitlement({ ...base, isPurchased: true }).hasAccess,
    ).toBe(true);
  });
});
