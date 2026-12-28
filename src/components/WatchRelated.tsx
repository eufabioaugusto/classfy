import { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useIsMobile } from "@/hooks/use-mobile";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Play, Clock, ShoppingCart } from "lucide-react";
import { PlanCrown } from "@/components/plans/PlanCrown";
import { Badge } from "@/components/ui/badge";
import { useMiniPlayer } from "@/contexts/MiniPlayerContext";
import { useAuth } from "@/contexts/AuthContext";
import { includesTier, minimumPlan } from "@/config/officialPlans";
import { UpgradeModal } from "@/components/UpgradeModal";
import { PurchaseModal } from "@/components/PurchaseModal";
import { Database } from "@/integrations/supabase/types";

interface WatchRelatedProps {
  embedded?: boolean;
  contentId: string;
  categoryId?: string | null;
  tags: string[] | null;
  contentType: "aula" | "short" | "podcast" | "curso" | "live";
  currentContent?: {
    id: string;
    title: string;
    thumbnail_url?: string;
    file_url: string;
    media_asset_id?: string | null;
    duration_seconds?: number;
    creator?: { display_name: string } | null;
  };
  currentTime?: number;
}

type ContentVisibility = Database["public"]["Enums"]["content_visibility"];

interface RelatedContent {
  id: string;
  title: string;
  thumbnail_url: string;
  duration_seconds: number;
  views_count: number;
  content_type: "aula" | "short" | "podcast" | "curso" | "live";
  visibility: ContentVisibility | null;
  minimum_tier?: string | null;
  price: number | null;
  is_free: boolean;
  discount?: number | null;
  creator_id?: string;
  creator?: {
    display_name?: string | null;
  } | null;
}

export const WatchRelated = ({ embedded = false, contentId, categoryId, tags, contentType, currentContent, currentTime }: WatchRelatedProps) => {
  const [relatedContents, setRelatedContents] = useState<RelatedContent[]>([]);
  const [loading, setLoading] = useState(true);
  const [purchasedContentIds, setPurchasedContentIds] = useState<string[]>([]);
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [purchaseModalOpen, setPurchaseModalOpen] = useState(false);
  const [selectedContent, setSelectedContent] = useState<RelatedContent | null>(null);
  const [requiredPlan, setRequiredPlan] = useState<"pro" | "premium">("pro");
  
  const navigate = useNavigate();
  const location = useLocation();
  const isMobile = useIsMobile();
  const { startMiniPlayer } = useMiniPlayer();
  const { user, profile } = useAuth();

  useEffect(() => {
    fetchRelatedContents();
    if (user) {
      fetchPurchasedContents();
    }
  }, [contentId, categoryId, tags, user]);

  const fetchPurchasedContents = async () => {
    if (!user) return;
    
    const { data } = await supabase
      .from('purchased_contents')
      .select('content_id')
      .eq('user_id', user.id)
      .in('status', ['confirmed', 'legacy_confirmed']);
    
    if (data) {
      setPurchasedContentIds(data.map(p => p.content_id));
    }
  };

  const fetchRelatedContents = async () => {
    try {
      setLoading(true);

      let query = supabase
        .from('contents')
        .select(`
          id,
          title,
          thumbnail_url,
          duration_seconds,
          views_count,
          content_type,
          visibility,
          minimum_tier,
          price,
          is_free,
          discount,
          creator_id,
          creator:profiles!creator_id(display_name)
        `)
        .eq('status', 'approved')
        .neq('id', contentId)
        .limit(6);

      // Priorizar mesma categoria
      if (categoryId) {
        query = query.eq('category_id', categoryId);
      }

      // Se tiver tags, buscar por overlap
      if (tags && tags.length > 0) {
        query = query.overlaps('tags', tags);
      }

      const { data, error } = await query;

      if (error) throw error;

      // Relax the filters when the catalog has no exact category/tag match.
      if (!data?.length && (categoryId || tags?.length)) {
        const { data: fallback, error: fallbackError } = await supabase
          .from('contents')
          .select('id, title, thumbnail_url, duration_seconds, views_count, content_type, visibility, minimum_tier, price, is_free, discount, creator_id, creator:profiles!creator_id(display_name)')
          .eq('status', 'approved').eq('content_type', contentType).neq('id', contentId)
          .order('views_count', { ascending: false }).limit(6);
        if (fallbackError) throw fallbackError;
        setRelatedContents(fallback || []);
      } else {
        setRelatedContents(data || []);
      }
    } catch (error) {
      console.error('Error fetching related contents:', error);
    } finally {
      setLoading(false);
    }
  };

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const checkAccess = (content: RelatedContent): { hasAccess: boolean; reason?: 'plan' | 'purchase' } => {
    // Creator/Owner always has access
    if (user && content.creator_id === user.id) {
      return { hasAccess: true };
    }

    const userPlan = profile?.membership?.plan ?? profile?.plan ?? 'free';
    const visibility = content.visibility || 'free';
    const isPaid = !content.is_free && content.price && content.price > 0;
    
    // Check plan-based access
    if ((visibility === 'premium' || visibility === 'pro') &&
        !includesTier(userPlan, minimumPlan(visibility, content.minimum_tier))) {
      return { hasAccess: false, reason: 'plan' };
    }
    
    // Check if paid content
    if (isPaid && !purchasedContentIds.includes(content.id)) {
      return { hasAccess: false, reason: 'purchase' };
    }
    
    return { hasAccess: true };
  };

  const handleContentClick = (content: RelatedContent) => {
    const { hasAccess, reason } = checkAccess(content);
    
    if (!hasAccess) {
      setSelectedContent(content);
      if (reason === 'plan') {
        const visibility = content.visibility || 'pro';
        setRequiredPlan(visibility === 'premium' ? 'premium' : 'pro');
        setUpgradeModalOpen(true);
      } else if (reason === 'purchase') {
        setPurchaseModalOpen(true);
      }
      return;
    }
    
    // If we have current content and time > 0, start mini player for current video
    if (currentContent && currentTime && currentTime > 5) {
      startMiniPlayer({
        id: currentContent.id,
        title: currentContent.title,
        subtitle: currentContent.creator?.display_name,
        thumbnail_url: currentContent.thumbnail_url,
        file_url: currentContent.file_url,
        media_asset_id: currentContent.media_asset_id,
        duration_seconds: currentContent.duration_seconds,
        creator: currentContent.creator ? { display_name: currentContent.creator.display_name } : undefined,
      }, currentTime);
    }
    navigate(`/watch/${content.id}`, isMobile ? { state: { backgroundLocation: location } } : undefined);
  };


  if (loading) {
    return (
      <Card className={embedded ? "border-0 bg-transparent shadow-none" : "overflow-hidden bg-muted/30"}>
        <div className={embedded ? "hidden" : "p-4 border-b border-border"}>
          <h5 className="font-semibold">Relacionados</h5>
        </div>
        <div className={embedded ? "space-y-3" : "p-4 space-y-4"}>
          {[...Array(4)].map((_, i) => (
            <div key={i} className="flex gap-3">
              <Skeleton className="w-32 h-20 rounded-lg" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-3 w-2/3" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </div>
          ))}
        </div>
      </Card>
    );
  }

  if (relatedContents.length === 0) {
    return embedded ? <p className="rounded-2xl bg-muted/30 p-5 text-sm text-muted-foreground">Novas sugestões aparecerão aqui quando houver mais conteúdos disponíveis.</p> : null;
  }

  // Separate free/plan-based content from paid content
  const freeOrPlanContent = relatedContents.filter(c => c.is_free || !c.price || c.price <= 0);
  const paidContent = relatedContents.filter(c => !c.is_free && c.price && c.price > 0);

  const renderContentCard = (content: RelatedContent) => {
    const isPaid = !content.is_free && content.price && content.price > 0;
    const isPro = content.visibility === 'pro';
    const isPremium = content.visibility === 'premium';
    const discount = content.discount || 0;
    const finalPrice = isPaid ? (content.price || 0) * (1 - discount / 100) : 0;
    
    return (
      <button type="button"
        key={content.id}
        onClick={() => handleContentClick(content)}
        className={embedded ? "flex w-full gap-3 rounded-2xl border border-border/60 p-3 text-left transition-colors hover:bg-muted/40 group" : "flex gap-3 cursor-pointer group"}
      >
        <div className="relative w-32 h-20 rounded-lg overflow-hidden flex-shrink-0 bg-muted">
          <img
            src={content.thumbnail_url}
            alt={content.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
          />
          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
            <Play className="h-6 w-6 text-white fill-white" />
          </div>
          
          {/* Plan indicator - Top Right */}
          {(isPro || isPremium) && (
            <div className="absolute top-1 right-1">
              <PlanCrown plan={minimumPlan(content.visibility, content.minimum_tier)} className="w-4 h-4 drop-shadow-lg" />
            </div>
          )}
          
          {/* Paid indicator - Top Left */}
          {isPaid && (
            <div className="absolute top-1 left-1 flex gap-1">
              <Badge className="bg-badge-hot/95 backdrop-blur-md text-white font-semibold text-[8px] px-1 py-0.5 shadow-md flex items-center gap-0.5">
                <ShoppingCart className="w-2.5 h-2.5" />
                R$ {finalPrice.toFixed(0)}
              </Badge>
              {discount > 0 && (
                <Badge className="bg-green-600/95 backdrop-blur-md text-white font-semibold text-[8px] px-1 py-0.5 shadow-md">
                  -{discount}%
                </Badge>
              )}
            </div>
          )}
          
          <div className="absolute bottom-1 right-1 bg-black/80 text-white text-xs px-1.5 py-0.5 rounded">
            {formatDuration(content.duration_seconds)}
          </div>
        </div>
        <div className="flex-1 min-w-0">
          <h6 className="font-medium text-sm line-clamp-2 group-hover:text-primary transition-colors">
            {content.title}
          </h6>
          <p className="text-xs text-muted-foreground mt-1">
            {content.creator?.display_name || "Criador"}
          </p>
          <p className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
            <Clock className="h-3 w-3" />
            {content.views_count.toLocaleString()} visualizações
          </p>
        </div>
      </button>
    );
  };

  return (
    <>
      <Card className={embedded ? "border-0 bg-transparent shadow-none" : "overflow-hidden bg-muted/30"}>
        <div className={embedded ? "hidden" : "p-4 border-b border-border"}>
          <h5 className="font-semibold">Relacionados</h5>
        </div>
        <ScrollArea className={embedded ? "" : "h-[600px]"}>
          <div className={embedded ? "space-y-3" : "p-4 space-y-4"}>
            {/* Free/Plan-based content first */}
            {freeOrPlanContent.map(renderContentCard)}
            
            {/* Paid content section */}
            {paidContent.length > 0 && (
              <>
                <div className="pt-4 pb-2 border-t border-border">
                  <h6 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                    <ShoppingCart className="w-3 h-3" />
                    Itens pagos
                  </h6>
                </div>
                {paidContent.map(renderContentCard)}
              </>
            )}
          </div>
        </ScrollArea>
      </Card>

      <UpgradeModal 
        open={upgradeModalOpen} 
        onOpenChange={setUpgradeModalOpen}
        requiredPlan={requiredPlan}
        minimumTier={selectedContent?.minimum_tier}
      />

      {selectedContent && (
        <PurchaseModal
          open={purchaseModalOpen}
          onOpenChange={setPurchaseModalOpen}
          content={{
            id: selectedContent.id,
            title: selectedContent.title,
            thumbnail_url: selectedContent.thumbnail_url,
            price: selectedContent.price || 0,
            creator_name: selectedContent.creator?.display_name || "Criador"
          }}
        />
      )}
    </>
  );
};
