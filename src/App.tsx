import { GlobalClassy } from "@/components/classy/GlobalClassy";
import { OnboardingGate } from "@/components/onboarding/OnboardingGate";
import { captureReferral, readReferralClaim } from "@/lib/referrals/attribution";
import { AppNotifications } from "@/components/AppNotifications";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { SubscriptionCheckoutProvider } from "./components/billing/SubscriptionCheckoutProvider";
import { ThemeProvider } from "./contexts/ThemeContext";
import { MiniPlayerProvider, useMiniPlayer } from "./contexts/MiniPlayerContext";
import { supabase } from "@/integrations/supabase/client";
import { useEffect, useRef, useState, Suspense, lazy, Fragment } from "react";
import { GlobalLoader } from "./components/GlobalLoader";
import { LiveLoadingScreen } from "./components/live/LiveLoadingScreen";
import { MobileBottomNav } from "./components/MobileBottomNav";
import { RouteLoadBoundary } from "./components/RouteLoadBoundary";
import { MiniPlayer } from "./components/MiniPlayer";
import { useIsMobile } from "@/hooks/use-mobile";
import { initializeStudioExitGuard } from "@/components/studio/editor/useStudioExitGuard";

// Window POP listeners run at the same target; register the scoped Studio
// dispatcher before BrowserRouter so a pending draft can finish before unmount.
initializeStudioExitGuard();

// Lazy load all pages for maximum code splitting
const Onboarding = lazy(() => import("./pages/Onboarding"));
const Index = lazy(() => import("./pages/Index"));
const Legal = lazy(() => import("./pages/Legal"));
const Auth = lazy(() => import("./pages/Auth"));
const Conta = lazy(() => import("./pages/Conta"));
const DownloadsPage = lazy(() => import("./pages/DownloadsPage"));
const Historico = lazy(() => import("./pages/Historico"));
const Favoritos = lazy(() => import("./pages/Favoritos"));
const Salvos = lazy(() => import("./pages/Salvos"));
const Studio = lazy(() => import("./pages/Studio"));
const StudioProjects = lazy(() => import("./pages/StudioProjects"));
const StudioEditor = lazy(() => import("./pages/StudioEditor"));
const StudioRecord = lazy(() => import("./pages/StudioRecord"));
const StudioMonitor = lazy(() => import("./pages/StudioMonitor"));
const StudioMonitorAutoReceiver = lazy(() => import("./components/studio/editor/StudioMonitorAutoReceiver").then(module => ({ default: module.StudioMonitorAutoReceiver })));
const StudioUpload = lazy(() => import("./pages/StudioUpload"));
const StudioUploadCurso = lazy(() => import("./pages/StudioUploadCurso"));
const StudioContents = lazy(() => import("./pages/StudioContents"));
const AdminCreators = lazy(() => import("./pages/AdminCreators"));
const AdminContents = lazy(() => import("./pages/AdminContents"));
const AdminRewards = lazy(() => import("./pages/AdminRewards"));
const AdminMarketingMaterials = lazy(() => import("./pages/AdminMarketingMaterials"));
const AdminTranscriptions = lazy(() => import("./pages/AdminTranscriptions"));
const AdminFeaturedCreators = lazy(() => import("./pages/AdminFeaturedCreators"));
const AdminHomeHero = lazy(() => import("./pages/AdminHomeHero"));
const AdminWithdrawals = lazy(() => import("./pages/AdminWithdrawals"));
const AdminSettings = lazy(() => import("./pages/AdminSettings"));
const AdminProspects = lazy(() => import("./pages/AdminProspects"));
const AdminWaitlist = lazy(() => import("./pages/AdminWaitlist"));
const AdminCuration = lazy(() => import("./pages/AdminCuration"));
const AdminUsers = lazy(() => import("./pages/AdminUsers"));
const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const RewardsHistory = lazy(() => import("./pages/RewardsHistory"));
const Recompensas = lazy(() => import("./pages/Recompensas"));
const Carteira = lazy(() => import("./pages/Carteira"));
const BoostSuccess = lazy(() => import("./pages/BoostSuccess"));
const StudioBoosts = lazy(() => import("./pages/StudioBoosts"));
const StudioAnalytics = lazy(() => import("./pages/StudioAnalytics"));
const StudioGoals = lazy(() => import("./pages/StudioGoals"));
const Study = lazy(() => import("./pages/Study"));
const NewStudy = lazy(() => import("./pages/NewStudy"));
const Messages = lazy(() => import("./pages/Messages"));
const Watch = lazy(() => import("./pages/Watch"));
const Listen = lazy(() => import("./pages/Listen"));
const Shorts = lazy(() => import("./pages/Shorts"));
const Planos = lazy(() => import("./pages/Planos"));
const FeaturedCreatorPage = lazy(() => import("./pages/FeaturedCreatorPage"));
const StudioLive = lazy(() => import("./pages/StudioLive"));
const LiveBroadcast = lazy(() => import("./pages/LiveBroadcast"));
const LiveWatch = lazy(() => import("./pages/LiveWatch"));

const CreatorProfile = lazy(() => import("./pages/CreatorProfile"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const NotFound = lazy(() => import("./pages/NotFound"));
const MediaAudit = lazy(() => import("./pages/MediaAudit"));
const FrontV2Lab = lazy(() => import("./pages/FrontV2Lab"));


const queryClient = new QueryClient();

function AppContent() {
  const location = useLocation();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const { user, role, loading: authLoading } = useAuth();
  const { closeMiniPlayer } = useMiniPlayer();
  const backgroundLocation = isMobile ? (location.state as any)?.backgroundLocation : null;
  const isBroadcastRoute = /^\/live\/[^/]+\/broadcast\/?$/.test(location.pathname);
  const isStudioWorkspace = /^\/studio\/projects\/[^/]+\/?$/.test(location.pathname) || /^\/studio\/(record|monitor)\/?$/.test(location.pathname);
  const liveRouteId = /^\/live\/([^/]+)\/?$/.exec(location.pathname)?.[1] ?? null;
  const [liveSessionId, setLiveSessionId] = useState<string | null>(liveRouteId);
  const [liveReturnPath, setLiveReturnPath] = useState("/");
  const previousLocation = useRef(location);

  useEffect(() => {
    if (isBroadcastRoute || isStudioWorkspace || location.pathname === "/auth") {
      setLiveSessionId(null);
    }
    if (liveRouteId) {
      if (!/^\/live\/[^/]+\/?$/.test(previousLocation.current.pathname)) {
        const previous = previousLocation.current;
        setLiveReturnPath(previous.pathname === "/auth" ? "/" : `${previous.pathname}${previous.search}${previous.hash}`);
      }
      setLiveSessionId(liveRouteId);
    }
    previousLocation.current = location;
  }, [isBroadcastRoute, isStudioWorkspace, liveRouteId, location]);

  const activeLiveId = isBroadcastRoute || isStudioWorkspace || location.pathname === "/auth" ? null : liveRouteId ?? liveSessionId;
  useEffect(() => {
    if (activeLiveId) closeMiniPlayer();
  }, [activeLiveId, closeMiniPlayer]);
  useEffect(() => {
    if (isStudioWorkspace) closeMiniPlayer();
  }, [isStudioWorkspace, closeMiniPlayer]);
  const closeLive = () => {
    if (liveRouteId) navigate(liveReturnPath);
    setLiveSessionId(null);
  };
  const loadingLabels: Record<string, string> = {
    "/studio": "Carregando Studio",
    "/studio/projects": "Carregando projetos",
    "/studio/record": "Abrindo gravação",
    "/studio/monitor": "Abrindo monitor do iPhone",
    "/studio/goals": "Carregando metas",
    "/studio/analytics": "Carregando Analytics",
    "/studio/contents": "Carregando conteúdos",
    "/studio/boosts": "Carregando boosts",
  };
  const liveOpening = isBroadcastRoute
    ? <LiveLoadingScreen title="Abrindo sua live" dark />
    : location.pathname === "/studio/live"
      ? <LiveLoadingScreen title="Carregando suas lives" />
      : <GlobalLoader label={loadingLabels[location.pathname]} />;

  useEffect(() => {
    const url = new URL(window.location.href);
    const code = url.searchParams.get("ref");
    if (code === null) return;
    url.searchParams.delete("ref");
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    if (!/^[A-Za-z0-9_-]{3,50}$/.test(code) || readReferralClaim()) return;
    const clickedAt = Date.now();
    void supabase.rpc("classfy_valid_referral", { p_code: code }).then(({ data }) => {
      if (!data || readReferralClaim()) return;
      captureReferral(window.location.origin + "/?ref=" + encodeURIComponent(code), clickedAt);
      if (import.meta.env.MODE !== "staging") {
        void supabase.functions.invoke("track-referral-click", { body: { referral_code: code } });
      }
    });
  }, [location.search]);

  const mainRoutes = (
    <>
      <Route path="/" element={<Index />} />
      <Route path="/onboarding" element={<Onboarding />} />
      <Route path="/auth" element={<Auth />} />
      <Route path="/privacidade" element={<Legal kind="privacy" />} />
      <Route path="/termos" element={<Legal kind="terms" />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/convite" element={<ResetPassword />} />
      <Route path="/conta" element={<Conta />} />
      <Route path="/offline/index.html" element={<DownloadsPage />} />
      <Route path="/historico" element={<Historico />} />
      <Route path="/favoritos" element={<Favoritos />} />
      <Route path="/salvos" element={<Salvos />} />
      <Route path="/studio" element={<Studio />} />
      <Route path="/studio/projects" element={<StudioProjects />} />
      <Route path="/studio/projects/:projectId" element={<StudioEditor />} />
      <Route path="/studio/record" element={<StudioRecord />} />
      <Route path="/studio/monitor" element={<StudioMonitor />} />
      <Route path="/studio/upload" element={<StudioUpload />} />
      <Route path="/studio/upload/curso" element={<StudioUploadCurso />} />
      <Route path="/studio/contents" element={<StudioContents />} />
      <Route path="/studio/boosts" element={<StudioBoosts />} />
      <Route path="/studio/analytics" element={<StudioAnalytics />} />
      <Route path="/studio/goals" element={<StudioGoals />} />
      <Route path="/admin" element={<AdminDashboard />} />
      <Route path="/admin/creators" element={<AdminCreators />} />
      <Route path="/admin/contents" element={<AdminContents />} />
      <Route path="/admin/rewards" element={<AdminRewards />} />
      <Route path="/admin/marketing" element={<AdminMarketingMaterials />} />
      <Route path="/admin/transcriptions" element={<AdminTranscriptions />} />
      <Route path="/admin/featured-creators" element={<AdminFeaturedCreators />} />
      <Route path="/admin/home-hero" element={<AdminHomeHero />} />
      <Route path="/admin/withdrawals" element={<AdminWithdrawals />} />
      <Route path="/admin/users" element={<AdminUsers />} />
      <Route path="/admin/economy" element={<AdminSettings />} />
      <Route path="/admin/settings" element={<Navigate to="/admin/economy" replace />} />
      <Route path="/admin/prospects" element={<AdminProspects />} />
      <Route path="/admin/waitlist" element={<AdminWaitlist />} />
      <Route path="/admin/curadoria" element={<AdminCuration />} />
      <Route path="/rewards-history" element={<RewardsHistory />} />
      <Route path="/recompensas" element={<Recompensas />} />
      <Route path="/carteira" element={<Carteira />} />
      <Route path="/boost-success" element={<BoostSuccess />} />
      <Route path="/listen/:id" element={<Listen />} />
      <Route path="/shorts" element={<Shorts />} />
      <Route path="/shorts/:id" element={<Shorts />} />
      <Route path="/c/new" element={<NewStudy />} />
      <Route path="/c/:id" element={<Study />} />
      <Route path="/study" element={<Study />} />
      <Route path="/planos" element={<Planos />} />
      <Route path="/messages" element={<Messages />} />
      <Route path="/studio/live" element={<StudioLive />} />
      <Route path="/live/:id/broadcast" element={<LiveBroadcast />} />
      <Route path="/live/:id" element={null} />
      <Route path="/creators/destaque/:slug" element={<FeaturedCreatorPage />} />
      <Route path="/lab/front-v2" element={<FrontV2Lab />} />
      <Route path="/:username" element={<CreatorProfile />} />
      {import.meta.env.DEV && <Route path="/dev/media-audit" element={<MediaAudit />} />}
      <Route path="*" element={<NotFound />} />
    </>
  );

  return (
    <>
      <OnboardingGate />
      {!authLoading && user && (role === 'creator' || role === 'admin') && !isMobile && <Suspense fallback={null}><StudioMonitorAutoReceiver /></Suspense>}
      {!isBroadcastRoute && !isStudioWorkspace && <GlobalClassy />}
      <RouteLoadBoundary>
        <Suspense fallback={liveOpening}>
          {backgroundLocation ? (
            <>
              {/* Background page (previous route) */}
              <Routes location={backgroundLocation}>{mainRoutes}</Routes>

              {/* Overlay route (Watch) */}
              <Routes location={location}>
                <Route path="/watch/:id" element={<Watch />} />
              </Routes>
            </>
          ) : (
            <Routes>
              {mainRoutes}
              <Route path="/watch/:id" element={<Watch />} />
            </Routes>
          )}
        </Suspense>
      </RouteLoadBoundary>
      {activeLiveId && (
        <Suspense fallback={liveOpening}>
          <LiveWatch
            key={activeLiveId}
            liveId={activeLiveId}
            minimized={!liveRouteId}
            onMinimize={() => navigate(liveReturnPath)}
            onExpand={() => navigate(`/live/${activeLiveId}`)}
            onClose={closeLive}
          />
        </Suspense>
      )}
      {!isBroadcastRoute && !isStudioWorkspace && !activeLiveId && location.pathname !== "/onboarding" && <MiniPlayer />}
      {!isBroadcastRoute && !isStudioWorkspace && !liveRouteId && location.pathname !== "/onboarding" && <MobileBottomNav />}
    </>
  );
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
          <SubscriptionCheckoutProvider>
          <MiniPlayerProvider>
            <TooltipProvider>
              <AppNotifications />
              <AppContent />
            </TooltipProvider>
          </MiniPlayerProvider>
          </SubscriptionCheckoutProvider>
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  </QueryClientProvider>
);

export default App;
