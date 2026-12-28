import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Play, Clock, BookOpen, Lock, ShoppingCart, Zap, Sparkles } from "lucide-react";
import { PlanCrown } from "@/components/plans/PlanCrown";
import { includesTier, minimumPlan, planTitle } from "@/config/officialPlans";
import { useNavigate, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useState, useEffect, useRef, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { CreatorLink } from "@/components/CreatorLink";
import { FeaturedBadge } from "@/components/FeaturedBadge";
import { useIsMobile } from "@/hooks/use-mobile";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";

interface ContentCardProps {
  id?: string;
  title?: string;
  description?: string;
  thumbnail?: string;
  creatorName?: string;
  creatorAvatar?: string;
  duration?: number;
  lessonCount?: number;
  isFree?: boolean;
  price?: number;
  requiredPlan?: "free" | "pro" | "premium";
  views?: number;
  contentType?: "video" | "course";
  content?: any;
  onClick?: () => void;
  visibility?: "free" | "pro" | "premium" | "paid";
  discount?: number;
  isPurchased?: boolean;
  onPurchaseClick?: () => void;
  aspectRatio?: "default" | "square" | "vertical";
  userPlan?: "free" | "pro" | "premium";
  onUpgradeClick?: (plan: "pro" | "premium") => void;
  isBoosted?: boolean;
  visualVariant?: "legacy" | "v2";
}

export const ContentCard = ({
  id: propId,
  title: propTitle,
  description: propDescription,
  thumbnail: propThumbnail,
  creatorName: propCreatorName,
  creatorAvatar: propCreatorAvatar,
  duration: propDuration,
  lessonCount: propLessonCount,
  isFree: propIsFree,
  price: propPrice,
  requiredPlan: propRequiredPlan,
  views: propViews,
  contentType: propContentType,
  content,
  onClick,
  visibility: propVisibility,
  discount: propDiscount,
  isPurchased: propIsPurchased,
  onPurchaseClick,
  aspectRatio = "default",
  userPlan = "free",
  onUpgradeClick,
  isBoosted: propIsBoosted,
  visualVariant = "legacy",
}: ContentCardProps) => {
  // Support both formats: direct props or content object
  const id = propId || content?.id;
  const title = propTitle || content?.title;
  const description = propDescription || content?.description;
  const thumbnail = propThumbnail || content?.thumbnail_url || "/placeholder.svg";
  const creatorName = propCreatorName || content?.profiles?.display_name || "Creator";
  const creatorAvatar = propCreatorAvatar || content?.profiles?.avatar_url;
  const creatorId = content?.creator_id || content?.profiles?.id;
  const channelName = content?.profiles?.creator_channel_name;
  const duration = propDuration || content?.duration_minutes || (content?.duration_seconds ? Math.round(content.duration_seconds / 60) : null);
  const lessonCount = propLessonCount || content?.lesson_count;
  const isFree = propIsFree !== undefined ? propIsFree : (content?.is_free ?? true);
  const price = propPrice || content?.price;
  const requiredPlan = propRequiredPlan || content?.required_plan;
  const views = propViews || content?.views_count || 0;
  const contentType = propContentType || content?.content_type || "video";
  const visibility = propVisibility || content?.visibility || "free";
  const discount = propDiscount !== undefined ? propDiscount : content?.discount || 0;
  const isPurchased = propIsPurchased !== undefined ? propIsPurchased : false;
  const navigate = useNavigate();
  const location = useLocation();
  const { user, profile } = useAuth();
  const tier = minimumPlan(visibility, content?.minimum_tier);
  const subscribedPlan = profile?.membership?.plan ?? userPlan;
  const isRestricted = !isFree || requiredPlan;
  const isPaid = visibility === "paid";
  const [isBoosted, setIsBoosted] = useState(propIsBoosted ?? false);
  const [isHovered, setIsHovered] = useState(false);
  const [shouldAutoplay, setShouldAutoplay] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const isMobile = useIsMobile();
  const isShort = (content?.content_type || contentType) === "short";
  const isPodcast = (content?.content_type || contentType) === "podcast";
  const videoUrl = content?.file_url || content?.video_url;
  const hasVideo = !!videoUrl && !isPodcast;

  // Only allow hover preview for content the user can access (free or matching plan/purchased)
  const canPreview = useMemo(() => {
    if (visibility === "free") return true;
    if (visibility === "paid") return isPurchased;
    if (visibility === "pro" || visibility === "premium") return includesTier(subscribedPlan, tier);
    return true;
  }, [visibility, isPurchased, subscribedPlan, tier]);
  // Disable video hover previews globally to save Supabase CDN bandwidth as requested
  const hasPreviewableVideo = false;
  const publishedAt = content?.published_at || content?.created_at;

  // Check if content is new (published within last 48 hours)
  const isNew = useMemo(() => {
    if (!publishedAt) return false;
    const publishDate = new Date(publishedAt);
    const now = new Date();
    const diffHours = (now.getTime() - publishDate.getTime()) / (1000 * 60 * 60);
    return diffHours <= 48;
  }, [publishedAt]);

  // Only fetch boost status if not provided as prop
  useEffect(() => {
    if (propIsBoosted !== undefined || !id) return;
    const checkBoost = async () => {
      const { data, error } = await supabase.rpc("is_content_boosted", { p_content_id: id });
      if (!error && data) setIsBoosted(data);
    };
    checkBoost();
  }, [id, propIsBoosted]);

  // Handle hover autoplay for desktop (only if user has access)
  useEffect(() => {
    if (!hasPreviewableVideo || isMobile) return;
    if (isHovered && videoRef.current) {
      videoRef.current.currentTime = 0;
      const playPromise = videoRef.current.play();
      if (playPromise !== undefined) playPromise.catch(() => {});
    } else if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.currentTime = 0;
      setVideoReady(false);
    }
  }, [isHovered, hasPreviewableVideo, isMobile]);

  // Handle mobile autoplay (shorts only)
  useEffect(() => {
    if (!isShort || !videoUrl || !isMobile || !shouldAutoplay) return;
    if (videoRef.current) {
      const playPromise = videoRef.current.play();
      if (playPromise !== undefined) playPromise.catch(() => {});
    }
  }, [shouldAutoplay, isShort, videoUrl, isMobile]);

  const getPlanBadgeColor = (plan?: string) => {
    switch (plan) {
      case "pro":
        return "bg-badge-pro";
      case "premium":
        return "bg-badge-premium";
      default:
        return "bg-badge-free";
    }
  };

  const checkAccess = () => {
    // Creator/Owner always has access
    if (user && creatorId === user.id) {
      return true;
    }

    // A autenticacao ja foi exigida no inicio do clique.
    if (visibility === "free") {
      return true;
    }

    // Check if content is paid and user has purchased it
    if (visibility === "paid") {
      return isPurchased;
    }

    // Check plan-based access
    if (visibility === "pro" || visibility === "premium") return includesTier(subscribedPlan, tier);

    return true;
  };

  const handleClick = () => {
    // O catalogo e publico; qualquer reproducao ou compra exige uma sessao.
    if (!user) {
      navigate("/auth", { state: { from: `${location.pathname}${location.search}` } });
      return;
    }

    const hasAccess = checkAccess();

    if (!hasAccess) {
      // Block navigation and show appropriate modal
      if (visibility === "paid") {
        onPurchaseClick?.();
      } else if (visibility === "pro" || visibility === "premium") {
        onUpgradeClick?.(visibility);
      }
      return;
    }

    // Always check content type first for proper navigation
    const actualContentType = content?.content_type || contentType;
    
    // Navigate to shorts feed starting with this short
    if (actualContentType === "short") {
      navigate(`/shorts/${id}`);
    } else if (onClick) {
      onClick();
    } else {
      navigate(`/watch/${id}`, isMobile ? { state: { backgroundLocation: location } } : undefined);
    }
  };

  return (
    <div
      className={cn("group flex cursor-pointer flex-col", visualVariant === "v2" && "cf2-home-content-card")}
      data-classy-ref-type={["course", "curso"].includes(contentType) ? undefined : "content"}
      data-classy-ref-id={["course", "curso"].includes(contentType) ? undefined : (content?.id || id)}
      data-classy-title={content?.title || title}
      onClick={handleClick}
      onMouseEnter={() => !isMobile && setIsHovered(true)}
      onMouseLeave={() => !isMobile && setIsHovered(false)}
    >
      {/* Thumbnail with dynamic aspect ratio - 12px radius like YouTube */}
      <div
        className={`relative overflow-hidden bg-muted rounded-[12px] ${visualVariant === "v2" ? "cf2-home-content-card__media" : ""} ${
          aspectRatio === "square" ? "aspect-square" : aspectRatio === "vertical" ? "aspect-[9/16]" : "aspect-[16/9]"
        }`}
      >
        <img
          src={thumbnail}
          alt={title}
          loading={visualVariant === "v2" ? "lazy" : undefined}
          className={`w-full h-full object-cover transition-all duration-500 ease-out ${
            hasPreviewableVideo && videoReady && (isHovered || shouldAutoplay) 
              ? "opacity-0 scale-105" 
              : "opacity-100 scale-100 group-hover:scale-105"
          }`}
        />

        {/* Video hover preview (only for accessible content) */}
        {hasPreviewableVideo && (
          <video
            ref={videoRef}
            src={!isMobile && isHovered ? videoUrl : undefined}
            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-500 ease-out ${
              videoReady && (isHovered || shouldAutoplay) ? "opacity-100" : "opacity-0"
            }`}
            muted
            loop
            playsInline
            preload="none"
            onCanPlay={() => setVideoReady(true)}
          />
        )}

        {/* Hover overlay */}
        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-all duration-300" />

        {/* Boost badge - Top Left */}
        {isBoosted && (
          <div className="absolute top-2 left-2">
            <Badge className="bg-primary/95 backdrop-blur-md text-primary-foreground font-semibold text-[10px] px-2 py-0.5 shadow-md flex items-center gap-1">
              <Zap className="w-3 h-3" />
              Anúncio
            </Badge>
          </div>
        )}

        {/* NEW badge - Top Left (below boost if both present) */}
        {isNew && !isBoosted && (
          <div className="absolute top-2 left-2">
            <span className="bg-black/50 text-white font-bold text-[10px] px-2 py-0.5 rounded shadow-md transition-colors duration-300 group-hover:bg-black/75">
              NOVO
            </span>
          </div>
        )}

        {/* Tier badge - Top Right */}
        {visibility === "premium" && !isPurchased && (
          <div className="absolute top-2 right-2">
            <div className="bg-black/55 backdrop-blur-[2px] text-white border border-white/10 font-bold text-[9px] px-1.5 py-0.5 rounded flex items-center gap-1 shadow-md">
              <span className="text-white/90">{planTitle(tier).toUpperCase()}</span>
              <PlanCrown plan={tier} className="w-3 h-3" />
            </div>
          </div>
        )}
        {visibility === "pro" && !isPurchased && (
          <div className="absolute top-2 right-2">
            <div className="bg-black/55 backdrop-blur-[2px] text-white border border-white/10 font-bold text-[9px] px-1.5 py-0.5 rounded flex items-center gap-1 shadow-md">
              <span className="text-white/90">{planTitle(tier).toUpperCase()}</span>
              <PlanCrown plan={tier} className="w-3 h-3" />
            </div>
          </div>
        )}

        {/* Duration/Lessons - Bottom Right */}
        <div className="absolute bottom-2 right-2 flex gap-1">
          {duration && (
            <Badge
              variant="secondary"
              className="bg-black/80 text-white border-0 text-[11px] font-medium px-1.5 py-0.5"
            >
              {duration}min
            </Badge>
          )}
          {lessonCount && (
            <Badge
              variant="secondary"
              className="bg-black/80 text-white border-0 text-[11px] font-medium px-1.5 py-0.5"
            >
              {lessonCount} aulas
            </Badge>
          )}
        </div>
      </div>

      {/* Content Info - YouTube style */}
      <div className={cn("flex gap-3 pt-3", visualVariant === "v2" && "cf2-home-content-card__info")}>
        {/* Avatar */}
        <div className="flex-shrink-0">
          <CreatorLink
            creatorId={creatorId}
            creatorName={creatorName}
            creatorAvatar={creatorAvatar}
            channelName={channelName}
            avatarSize="md"
            showName={false}
          />
        </div>

        {/* Text content */}
        <div className="flex-1 min-w-0">
          {/* Title row with optional buy button */}
          <div className="flex items-start gap-2">
            <h3 className="flex-1 font-medium text-sm sm:text-base leading-snug line-clamp-2 text-foreground group-hover:text-primary transition-colors">
              {title}
            </h3>
            
            {/* Buy button + price for paid content */}
            {isPaid && !isPurchased && (
              <div className="flex flex-col items-end gap-0.5 flex-shrink-0">
                <Button
                  size="sm"
                  className="h-7 px-3 text-xs"
                  onClick={(e) => {
                    e.stopPropagation();
                    onPurchaseClick?.();
                  }}
                >
                  <ShoppingCart className="w-3.5 h-3.5 mr-1.5" />
                  Comprar
                </Button>
                <span className="text-[10px] sm:text-[11px] font-semibold text-foreground">
                  {discount > 0 ? (
                    <>
                      <span className="text-primary">R$ {(price * (1 - discount / 100)).toFixed(2)}</span>
                      <span className="ml-1 line-through text-muted-foreground text-[9px]">
                        R$ {price.toFixed(2)}
                      </span>
                    </>
                  ) : (
                    `R$ ${price?.toFixed(2)}`
                  )}
                </span>
              </div>
            )}
          </div>

          {/* Creator name */}
          <p className="text-[11px] sm:text-xs text-muted-foreground mt-1 truncate flex items-center gap-1">
            {creatorName}
            <FeaturedBadge creatorId={creatorId} size="xs" />
          </p>

          {/* Views */}
          <div className="flex items-center gap-2 mt-0.5">
            <span className="text-[11px] sm:text-xs text-muted-foreground">
              {views.toLocaleString()} views
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
