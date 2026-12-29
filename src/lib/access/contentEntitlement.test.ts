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

  it.each([
    ["free", "standard", false], ["standard", "standard", true],
    ["fundador", "plus", false], ["standard", "plus", false],
    ["plus", "standard", true], ["plus", "plus", true], ["plus", "premium", false],
    ["premium", "premium", true],
  ] as const)("aplica %s ao conteúdo %s também para o criador", (userPlan, minimumTier, expected) => {
    expect(evaluateContentEntitlement({
      visibility: "pro", minimumTier, userPlan, isAuthenticated: true, isOwner: true,
    }).hasAccess).toBe(expected);
  });

  it("bloqueia a aula original do criador Free e mantém a prévia de edição", () => {
    const input = { visibility: "pro" as const, userPlan: "free", isAuthenticated: true, isOwner: true };
    expect(evaluateContentEntitlement(input).reason).toBe("plan");
    expect(evaluateContentEntitlement({ ...input, isModerationPreview: true }).hasAccess).toBe(true);
    expect(evaluateContentEntitlement({ ...input, visibility: "free" }).hasAccess).toBe(true);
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
