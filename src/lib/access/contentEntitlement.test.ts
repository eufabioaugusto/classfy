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
  it.each(["standard", "fundador"])("limita %s às masterclasses Standard", userPlan => {
    const account = { userPlan, isAuthenticated: true };
    expect(evaluateContentEntitlement({ ...account, visibility: "pro", minimumTier: "standard" }).hasAccess).toBe(true);
    expect(evaluateContentEntitlement({ ...account, visibility: "pro", minimumTier: "plus" }).hasAccess).toBe(false);
    expect(evaluateContentEntitlement({ ...account, visibility: "premium" }).hasAccess).toBe(false);
  });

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
  ] as const)("aplica %s ao conteúdo %s de terceiros", (userPlan, minimumTier, expected) => {
    expect(evaluateContentEntitlement({
      visibility: "pro", minimumTier, userPlan, isAuthenticated: true,
    }).hasAccess).toBe(expected);
  });

  it("autoriza o criador Free a assistir ao próprio material em todos os níveis", () => {
    const input = { visibility: "pro" as const, userPlan: "free", isAuthenticated: true, isOwner: true };
    for (const minimumTier of ["standard", "plus", "premium"]) {
      expect(evaluateContentEntitlement({ ...input, minimumTier }).hasAccess).toBe(true);
    }
    expect(evaluateContentEntitlement({ ...input, isAuthenticated: false }).reason).toBe("auth");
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
