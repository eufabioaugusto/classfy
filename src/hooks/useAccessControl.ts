import { useState, useCallback } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { evaluateContentEntitlement } from "@/lib/access/contentEntitlement";

type Visibility = "free" | "pro" | "premium" | "paid";
type BlockReason = "plan" | "purchase" | null;

interface AccessState {
  hasAccess: boolean;
  blockReason: BlockReason;
  requiredPlan: "pro" | "premium";
  isPurchased: boolean;
}

interface UseAccessControlProps {
  contentId?: string;
  minimumTier?: string | null;
  visibility?: Visibility;
  price?: number;
  isCourse?: boolean;
  creatorId?: string;
}

export function useAccessControl() {
  const { user, profile, role } = useAuth();
  const [accessState, setAccessState] = useState<AccessState>({
    hasAccess: false,
    blockReason: null,
    requiredPlan: "pro",
    isPurchased: false,
  });
  const [loading, setLoading] = useState(false);

  const checkAccess = useCallback(
    async ({
      contentId,
      visibility = "free",
      minimumTier,
      price = 0,
      isCourse = false,
      creatorId,
    }: UseAccessControlProps): Promise<AccessState> => {
      setLoading(true);

      try {
        // Default to blocked for safety
        let newState: AccessState = {
          hasAccess: false,
          blockReason: null,
          requiredPlan: "pro",
          isPurchased: false,
        };

        // Creator/Owner always has access
        if (user && creatorId && user.id === creatorId) {
          newState = {
            hasAccess: true,
            blockReason: null,
            requiredPlan: "pro",
            isPurchased: false,
          };
          setAccessState(newState);
          return newState;
        }

        // Not logged in
        if (!user || !profile) {
          if (visibility === "paid") {
            newState = {
              hasAccess: false,
              blockReason: "purchase",
              requiredPlan: "pro",
              isPurchased: false,
            };
          } else {
            const requiredPlan = visibility === "premium" ? "premium" : "pro";
            newState = {
              hasAccess: false,
              blockReason: "plan",
              requiredPlan,
              isPurchased: false,
            };
          }
          setAccessState(newState);
          return newState;
        }

        const userPlan = profile.membership?.plan ?? profile.plan ?? "free";

        // Handle paid content
        if (visibility === "paid" && contentId) {
          const { data: purchase } = await supabase
            .from("purchased_contents")
            .select("id")
            .eq("user_id", user.id)
            .eq("content_id", contentId)
            .in("status", ["confirmed", "legacy_confirmed"])
            .maybeSingle();

          if (purchase) {
            newState = {
              hasAccess: true,
              blockReason: null,
              requiredPlan: "pro",
              isPurchased: true,
            };
          } else {
            newState = {
              hasAccess: false,
              blockReason: "purchase",
              requiredPlan: "pro",
              isPurchased: false,
            };
          }
          setAccessState(newState);
          return newState;
        }

        const entitlement = evaluateContentEntitlement({
          visibility,
        minimumTier,
          userPlan,
          isAuthenticated: true,
          isAdmin: role === "admin",
        });
        newState = {
          hasAccess: entitlement.hasAccess,
          blockReason:
            entitlement.reason === "plan" || entitlement.reason === "purchase"
              ? entitlement.reason
              : null,
          requiredPlan: entitlement.requiredPlan,
          isPurchased: false,
        };

        setAccessState(newState);
        return newState;
      } finally {
        setLoading(false);
      }
    },
    [user, profile, role],
  );

  const checkCourseEnrollment = useCallback(
    async (courseId: string): Promise<boolean> => {
      if (!user) return false;

      const { data } = await supabase
        .from("course_enrollments")
        .select("id")
        .eq("user_id", user.id)
        .eq("course_id", courseId)
        .maybeSingle();

      return !!data;
    },
    [user],
  );

  return {
    ...accessState,
    loading,
    checkAccess,
    checkCourseEnrollment,
    userPlan: profile?.membership?.plan ?? profile?.plan ?? "free",
  };
}
