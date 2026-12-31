import { useAuth } from "@/contexts/AuthContext";
import { useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { evaluateContentEntitlement } from "@/lib/access/contentEntitlement";

interface ContentAccessParams {
  minimumTier?: string | null;
  visibility?: "free" | "pro" | "premium" | "paid";
  contentId?: string;
  isPurchased?: boolean;
}

export function useContentAccess() {
  const { user, profile, role } = useAuth();
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [showPurchaseModal, setShowPurchaseModal] = useState(false);
  const [requiredPlan, setRequiredPlan] = useState<"pro" | "premium">("pro");
  const [pendingContentId, setPendingContentId] = useState<string | null>(null);
  const [pendingContentPrice, setPendingContentPrice] = useState<number>(0);

  const userPlan = profile?.membership?.plan ?? profile?.plan ?? "free";

  const checkAccess = useCallback(
    async ({
      visibility = "free",
      minimumTier,
      contentId,
      isPurchased = false,
    }: ContentAccessParams): Promise<boolean> => {
      // A Classfy nao oferece playback anonimo, nem para conteudo Free.
      if (!user) {
        return false;
      }

      // Check if content is paid
      if (visibility === "paid") {
        // If already marked as purchased, allow
        if (isPurchased) return true;

        // If user is logged in, check purchase in database
        if (contentId) {
          const { data: purchase } = await supabase
            .from("purchased_contents")
            .select("id")
            .eq("user_id", user.id)
            .eq("content_id", contentId)
            .in("status", ["confirmed", "legacy_confirmed"])
            .maybeSingle();

          if (purchase) return true;
        }

        return false;
      }

      return evaluateContentEntitlement({
        visibility,
        minimumTier,
        userPlan,
        isAuthenticated: true,
        isAdmin: role === "admin",
      }).hasAccess;
    },
    [user, userPlan, role],
  );

  const checkAndHandleAccess = useCallback(
    async ({
      visibility = "free",
      minimumTier,
      contentId,
      isPurchased = false,
      price = 0,
    }: ContentAccessParams & { price?: number }): Promise<boolean> => {
      const hasAccess = await checkAccess({
        visibility,
        minimumTier,
        contentId,
        isPurchased,
      });

      if (!hasAccess) {
        setPendingContentId(contentId || null);
        setPendingContentPrice(price);

        if (visibility === "paid") {
          setShowPurchaseModal(true);
        } else if (visibility === "pro") {
          setRequiredPlan("pro");
          setShowUpgradeModal(true);
        } else if (visibility === "premium") {
          setRequiredPlan("premium");
          setShowUpgradeModal(true);
        }
        return false;
      }

      return true;
    },
    [checkAccess],
  );

  const closeModals = useCallback(() => {
    setShowUpgradeModal(false);
    setShowPurchaseModal(false);
    setPendingContentId(null);
  }, []);

  return {
    userPlan,
    checkAccess,
    checkAndHandleAccess,
    showUpgradeModal,
    setShowUpgradeModal,
    showPurchaseModal,
    setShowPurchaseModal,
    requiredPlan,
    pendingContentId,
    pendingContentPrice,
    closeModals,
  };
}
