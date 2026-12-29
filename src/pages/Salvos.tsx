import { useState, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useNavigate, useLocation } from "react-router-dom";
import { useIsMobile } from "@/hooks/use-mobile";
import { AppShell } from "@/components/layout";
import { ContentCard } from "@/components/ContentCard";
import { supabase } from "@/integrations/supabase/client";
import { Bookmark, AlertCircle } from "lucide-react";
import { UpgradeModal } from "@/components/UpgradeModal";
import { PurchaseModal } from "@/components/PurchaseModal";

export default function Salvos() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isMobile = useIsMobile();
  const [contents, setContents] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [showPurchaseModal, setShowPurchaseModal] = useState(false);
  const [requiredUpgradePlan, setRequiredUpgradePlan] = useState<"pro" | "premium">("pro");
  const [selectedContent, setSelectedContent] = useState<any>(null);

  const currentPlan = profile?.plan || "free";

  useEffect(() => {
    if (!user) {
      navigate("/auth");
      return;
    }
    loadSaved();
  }, [user, navigate]);

  const loadSaved = async () => {
    if (!user) return;

    setIsLoading(true);
    try {
      const { data: savedData, error: savedError } = await supabase
        .from("saved_contents")
        .select(
          `
          content_id,
          created_at,
          contents!inner (
            *,
            profiles:creator_id (
              display_name,
              avatar_url,
              creator_channel_name
            )
          )
        `
        )
        .eq("user_id", user.id)
        .eq("contents.status", "approved")
        .order("created_at", { ascending: false });

      if (savedError) throw savedError;

      const contentsList = (savedData || [])
        .map((saved: any) => saved.contents)
        .filter((content: any) => content !== null);

      setContents(contentsList);
    } catch (error) {
      console.error("Error loading saved contents:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleContentClick = (content: any) => {
    navigate(`/watch/${content.id}`, isMobile ? { state: { backgroundLocation: location } } : undefined);
  };

  const handleUpgradeClick = (plan: "pro" | "premium", content: any) => {
    setRequiredUpgradePlan(plan);
    setSelectedContent(content);
    setShowUpgradeModal(true);
  };

  const handlePurchaseClick = (content: any) => {
    setSelectedContent(content);
    setShowPurchaseModal(true);
  };

  return (
    <AppShell title="Salvos">
      <div className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-2">
            <Bookmark className="w-8 h-8 text-primary" fill="currentColor" />
            <h1 className="text-4xl font-bold text-foreground">Salvos</h1>
          </div>
          <p className="text-muted-foreground">
            Conteúdos salvos para assistir depois
          </p>
        </div>

        {isLoading && (
          <div className="text-center py-20">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-muted/50 border border-border/30">
              <div className="w-2 h-2 rounded-full bg-primary animate-pulse" />
              <p className="text-muted-foreground text-sm font-medium">
                Carregando conteúdos salvos...
              </p>
            </div>
          </div>
        )}

        {!isLoading && contents.length === 0 && (
          <div className="text-center py-20">
            <div className="flex flex-col items-center gap-4">
              <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center">
                <AlertCircle className="w-8 h-8 text-muted-foreground" />
              </div>
              <div>
                <h3 className="text-xl font-semibold mb-2">
                  Nenhum conteúdo salvo
                </h3>
                <p className="text-muted-foreground">
                  Salve conteúdos para assistir mais tarde
                </p>
              </div>
            </div>
          </div>
        )}

        {!isLoading && contents.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {contents.map((content) => (
              <ContentCard
                key={content.id}
                content={content}
                onClick={() => handleContentClick(content)}
                userPlan={currentPlan}
                onUpgradeClick={(plan) => handleUpgradeClick(plan, content)}
                onPurchaseClick={() => handlePurchaseClick(content)}
              />
            ))}
          </div>
        )}
      </div>

      <UpgradeModal
        open={showUpgradeModal}
        onOpenChange={setShowUpgradeModal}
        requiredPlan={requiredUpgradePlan}
        minimumTier={selectedContent?.minimum_tier}
      />
      {selectedContent && (
        <PurchaseModal
          open={showPurchaseModal}
          onOpenChange={setShowPurchaseModal}
          content={{
            id: selectedContent.id,
            title: selectedContent.title,
            thumbnail_url: selectedContent.thumbnail_url,
            price: selectedContent.price,
            discount: selectedContent.discount || 0,
            creator_name:
              selectedContent.profiles?.display_name ||
              selectedContent.creator?.display_name ||
              "Creator",
          }}
          onPurchaseComplete={() => {
            setShowPurchaseModal(false);
            setSelectedContent(null);
          }}
        />
      )}
    </AppShell>
  );
}
