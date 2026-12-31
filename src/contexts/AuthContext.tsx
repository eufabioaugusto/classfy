import { resolveReferralClaim } from "@/lib/referrals/attribution";
import { validateReferral } from "@/lib/referrals/validate";
import { clearPendingGoogleLogin, rememberCompletedGoogleLogin, rememberLoginMethod } from "@/lib/lastLoginMethod";
import React, { createContext, useContext, useEffect, useState, useRef } from "react";
import { User, Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { useLocation, useNavigate } from "react-router-dom";
import { useRewardSystem } from "@/hooks/useRewardSystem";
import { useRewardLedgerSync } from "@/hooks/useRewardLedgerSync";
import { getSafeErrorPayload, logAppEvent } from "@/lib/appLogger";

type AppRole = 'user' | 'creator' | 'admin';
type PlanType = 'free' | 'standard' | 'pro' | 'premium';
type CreatorStatus = 'none' | 'pending' | 'approved' | 'rejected';

interface UserProfile {
  plan: PlanType;
  badges?: string[];
  membership?: { subscription_id: string; plan: string; paid_until: string; canceled_at: string | null } | null;
  plan_expires_at: string | null;
  creator_status: CreatorStatus;
  creator_channel_name: string | null;
  avatar_url: string | null;
  display_name: string;
  bio: string | null;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  role: AppRole;
  profile: UserProfile | null;
  signIn: (email: string, password: string) => Promise<{ error: any }>;
  signUp: (email: string, password: string, displayName: string) => Promise<{ error: any }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const location = useLocation();
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [role, setRole] = useState<AppRole>('user');
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const navigate = useNavigate();
  const { checkDailyLogin } = useRewardSystem();
  useRewardLedgerSync(user?.id);
  
  // Track if we've already processed the initial session
  const hasProcessedSession = useRef(false);
  // Track the last user ID we processed daily login for
  const lastDailyLoginUserId = useRef<string | null>(null);
  // Track an in-flight daily login check to avoid racing getSession and INITIAL_SESSION
  const dailyLoginInFlightUserId = useRef<string | null>(null);
  // Track a user whose daily login should only run once the tab becomes visible
  const pendingVisibleDailyLoginUserId = useRef<string | null>(null);
  const dailyLoginRetryTimer = useRef<number>();
  const dailyLoginRetryCount = useRef(0);

  const fetchUserProfile = async (userId: string) => {
    try {
      // Fetch profile data
      const { data: profileData } = await supabase
        .from('profiles')
        .select('plan, plan_expires_at, creator_status, creator_channel_name, avatar_url, display_name, bio')
        .eq('id', userId)
        .single();

      if (profileData) {
        const [{ data: membership }, { data: badges }] = await Promise.all([
          supabase.from("classfy_memberships").select("subscription_id, plan, paid_until, canceled_at").eq("subscriber_id", userId)
            .is("superseded_at", null).gt("paid_until", new Date().toISOString()).maybeSingle(),
          supabase.rpc("classfy_visible_badges", { p_user: userId }),
        ]);
        setProfile({ ...profileData, membership, badges: badges ?? [] });
        await supabase.rpc("classfy_base_award");
      }

      // Fetch all user roles (user can have multiple)
      const { data: rolesData } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', userId);

      if (rolesData && rolesData.length > 0) {
        // Priority: admin > creator > user
        const roles = rolesData.map(r => r.role);
        if (roles.includes('admin')) {
          setRole('admin');
        } else if (roles.includes('creator')) {
          setRole('creator');
        } else {
          setRole('user');
        }
      }
    } catch (error) {
      console.error('Error fetching user profile:', error);
    }
  };

  const refreshProfile = async () => {
    if (user) {
      await fetchUserProfile(user.id);
    }
  };

  const verifySubscription = async (userId?: string) => {
    try {
      const { data, error } = await supabase.functions.invoke('verify-subscription');
      
      if (!error && data) {
        console.log('Subscription verified:', data);
        const profileUserId = userId || user?.id;
        if (profileUserId) {
          await fetchUserProfile(profileUserId);
        }
      }
    } catch (error) {
      console.error('Error verifying subscription:', error);
    }
  };

  // Handle daily login check - only once per session per user
  const handleDailyLogin = async (userId: string) => {
    // Prevent duplicate calls for the same user in this session
    if (lastDailyLoginUserId.current === userId || dailyLoginInFlightUserId.current === userId) {
      console.log('Daily login already checked for this user in this session');
      return;
    }

    dailyLoginInFlightUserId.current = userId;

    try {
      const processed = await checkDailyLogin(userId);
      if (processed !== false) {
        lastDailyLoginUserId.current = userId;
        dailyLoginRetryCount.current = 0;
      } else if (dailyLoginRetryCount.current < 2) {
        dailyLoginRetryCount.current++;
        window.clearTimeout(dailyLoginRetryTimer.current);
        dailyLoginRetryTimer.current = window.setTimeout(() => {
          if (document.visibilityState === 'visible') {
            void handleDailyLogin(userId);
          } else {
            pendingVisibleDailyLoginUserId.current = userId;
          }
        }, 1500 * dailyLoginRetryCount.current);
      }
    } finally {
      if (dailyLoginInFlightUserId.current === userId) {
        dailyLoginInFlightUserId.current = null;
      }
    }
  };

  const requestDailyLoginWhenVisible = (userId: string) => {
    if (['/reset-password', '/convite'].includes(window.location.pathname)) {
      return;
    }

    if (lastDailyLoginUserId.current === userId || dailyLoginInFlightUserId.current === userId) {
      return;
    }

    if (document.visibilityState === 'visible') {
      pendingVisibleDailyLoginUserId.current = null;
      handleDailyLogin(userId);
      return;
    }

    pendingVisibleDailyLoginUserId.current = userId;
  };

  useEffect(() => {
    const processPendingVisibleDailyLogin = () => {
      const pendingUserId = pendingVisibleDailyLoginUserId.current;

      if (!pendingUserId || document.visibilityState !== 'visible') {
        return;
      }

      pendingVisibleDailyLoginUserId.current = null;
      handleDailyLogin(pendingUserId);
    };

    document.addEventListener('visibilitychange', processPendingVisibleDailyLogin);
    window.addEventListener('focus', processPendingVisibleDailyLogin);

    // Set up auth state listener
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        console.log('Auth state change:', event);
        
        if (event === "SIGNED_OUT") {
          void import("@/lib/video/offline").then(module => module.clearDownloads()).catch(() => {});
        } else if (session?.user && (event === "SIGNED_IN" || event === "INITIAL_SESSION")) {
          const userId = session.user.id;
          setTimeout(() => void import("@/lib/video/offline").then(module => module.checkDownloads(userId)).catch(() => {}), 0);
        }
        setSession(session);
        setUser(session?.user ?? null);
        
        // Only process for specific events, not every state change
        if (session?.user) {
          if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION') {
            rememberCompletedGoogleLogin(session.user.last_sign_in_at);
          }
          // Only fetch profile on meaningful events
          if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION') {
            setTimeout(() => {
              fetchUserProfile(session.user.id);
              
              // Daily login only counts when the tab becomes visibly active to the user.
              if ((event === 'SIGNED_IN' || event === 'INITIAL_SESSION') && !['/reset-password', '/convite'].includes(window.location.pathname)) {
                requestDailyLoginWhenVisible(session.user.id);
              }
              
              verifySubscription(session.user.id);
            }, 0);
          }
        } else {
          setProfile(null);
          setRole('user');
          lastDailyLoginUserId.current = null;
          dailyLoginInFlightUserId.current = null;
          pendingVisibleDailyLoginUserId.current = null;
          dailyLoginRetryCount.current = 0;
          window.clearTimeout(dailyLoginRetryTimer.current);
        }
      }
    );

    // Check for existing session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      
      if (session?.user) {
        fetchUserProfile(session.user.id).finally(() => setLoading(false));

        // Only check daily login once on initial page load, and never on the reset-password page
        // (opening a recovery link creates a session but is not a real login)
        if (!hasProcessedSession.current && !['/reset-password', '/convite'].includes(window.location.pathname)) {
          hasProcessedSession.current = true;
          requestDailyLoginWhenVisible(session.user.id);
        } else {
          hasProcessedSession.current = true;
        }
        
        verifySubscription(session.user.id);
      } else {
        setLoading(false);
      }
    });

    return () => {
      subscription.unsubscribe();
      window.clearTimeout(dailyLoginRetryTimer.current);
      document.removeEventListener('visibilitychange', processPendingVisibleDailyLogin);
      window.removeEventListener('focus', processPendingVisibleDailyLogin);
    };
  }, []);

  const signIn = async (email: string, password: string) => {
    clearPendingGoogleLogin();
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    
    if (!error) {
      rememberLoginMethod("email");
      const requestedPath = (location.state as { from?: unknown } | null)?.from;
      const destination = typeof requestedPath === 'string'
        && requestedPath.startsWith('/') && !requestedPath.startsWith('//')
        && !requestedPath.startsWith('/auth') ? requestedPath : '/';
      navigate(destination, { replace: true });
    }
    
    return { error };
  };

  const signUp = async (email: string, password: string, displayName: string) => {
    const redirectUrl = `${window.location.origin}/`;
    const referralClaim = await resolveReferralClaim(validateReferral).catch(() => null);

    await logAppEvent({
      source: "auth_context",
      event: "supabase_signup_request_started",
      context: { email, redirectUrl, hasDisplayName: !!displayName.trim() },
    });
    
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: redirectUrl,
        data: {
          display_name: displayName,
          ...(referralClaim ? { referral_code: referralClaim.code, referral_expires: referralClaim.expires } : {}),
        }
      }
    });

    if (error) {
      await logAppEvent({
        level: "error",
        source: "auth_context",
        event: "supabase_signup_request_failed",
        message: error.message,
        context: { email, error: getSafeErrorPayload(error) },
      });
    } else {
      await logAppEvent({
        source: "auth_context",
        event: "supabase_signup_request_succeeded",
        context: {
          email,
          userId: data.user?.id,
          hasSession: !!data.session,
        },
      });
    }
    
    if (!error && data.user) {
      // Keep the original touch available for checkout after email confirmation.
      navigate("/");
    }
    
    return { error };
  };

  const signOut = async () => {
    await import("@/lib/video/offline").then(module => module.clearDownloads()).catch(() => {});
    await supabase.auth.signOut();
    setProfile(null);
    setRole('user');
    navigate("/auth");
  };

  return (
    <AuthContext.Provider value={{ user, session, loading, role, profile, signIn, signUp, signOut, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
};

// The standalone offline player has no live session or account actions.
export function useAuth(): AuthContextType;
export function useAuth(allowOffline: boolean): Pick<AuthContextType, "user">;
export function useAuth(allowOffline = false) {
  const context = useContext(AuthContext);
  if (context === undefined) {
    if (allowOffline) return { user: null };
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
