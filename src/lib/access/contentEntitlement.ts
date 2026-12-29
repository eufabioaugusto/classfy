import { includesTier, minimumPlan } from "@/config/officialPlans";

export type ContentVisibility = "free" | "pro" | "premium" | "paid";

export type AccessBlockReason = "auth" | "plan" | "purchase" | null;

export interface ContentEntitlementInput {
  visibility?: ContentVisibility | null;
  minimumTier?: string | null;
  userPlan?: string | null;
  isAuthenticated: boolean;
  isOwner?: boolean;
  isAdmin?: boolean;
  isModerationPreview?: boolean;
  isPurchased?: boolean;
}

export interface ContentEntitlement {
  hasAccess: boolean;
  reason: AccessBlockReason;
  requiredPlan: "pro" | "premium";
}

export const evaluateContentEntitlement = ({
  visibility = "free",
  minimumTier,
  userPlan,
  isAuthenticated,
  isOwner = false,
  isAdmin = false,
  isModerationPreview = false,
  isPurchased = false,
}: ContentEntitlementInput): ContentEntitlement => {
  const requiredPlan = visibility === "premium" ? "premium" : "pro";

  if (!isAuthenticated) {
    return { hasAccess: false, reason: "auth", requiredPlan };
  }

  if (isModerationPreview && (isOwner || isAdmin)) {
    return { hasAccess: true, reason: null, requiredPlan };
  }

  if (visibility === "paid") {
    return {
      hasAccess: isOwner || isPurchased,
      reason: isOwner || isPurchased ? null : "purchase",
      requiredPlan,
    };
  }

  const hasAccess = (visibility === "free" && !minimumTier) ||
    includesTier(userPlan ?? "free", minimumPlan(visibility, minimumTier));

  return { hasAccess, reason: hasAccess ? null : "plan", requiredPlan };
};
