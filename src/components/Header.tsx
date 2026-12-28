import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { Link, useNavigate } from "react-router-dom";
import { ClassfyLogo } from "@/components/ClassfyLogo";
import { Button } from "@/components/ui/button";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { NotificationBell } from "@/components/NotificationBell";
import { DirectMessagesButton } from "@/components/DirectMessagesButton";
import { FounderBadge } from "@/components/plans/PlanCrown";
import { planTitle } from "@/config/officialPlans";
import { AffiliateModal } from "@/components/AffiliateModal";
import { GlobalSearch } from "@/components/GlobalSearch";
import { useState } from "react";
import { Moon, Sun, Plus, CircleDot, BookOpen, LogIn, LogOut, Settings, Gift, User } from "lucide-react";
import { RewardAvatar } from "@/components/RewardAvatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useStudies } from "@/hooks/useStudies";
import { creatorActions } from "@/config/navigation";
import { cn } from "@/lib/utils";

export interface HeaderProps {
  variant?: "home" | "studio";
  title?: string;
  showSearch?: boolean;
  isExploreMode?: boolean;
  onModeChange?: (isExplore: boolean) => void;
  className?: string;
}

export function Header({ variant = "home", title, showSearch = false, isExploreMode = false, onModeChange, className }: HeaderProps) {
  const { user, signOut, profile, role } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const { activeCount, limits } = useStudies();
  const [affiliateModalOpen, setAffiliateModalOpen] = useState(false);
  
  const currentPlan = profile?.membership?.plan ?? profile?.plan ?? 'free';
  const limitText = limits.studies === Infinity ? 'ilimitados' : `${activeCount}/${limits.studies}`;

  return (
    <header className={cn("cf2-app-header sticky top-0 z-50 border-b border-border/20 bg-background/95 backdrop-blur-xl", className)}>
      <div className="flex items-center justify-between gap-2 px-3 sm:px-6 py-3 sm:py-4">
        <div className="flex min-w-0 items-center gap-2 sm:gap-4">
          <SidebarTrigger />
          {/* Logo visible only on mobile when menu is closed */}
          <Link to="/" aria-label="Classfy — início" className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:hidden">
            <ClassfyLogo symbolClassName="h-6 w-6" />
          </Link>
          {title && <h1 className="min-w-0 text-lg sm:text-2xl font-bold text-foreground truncate max-w-[150px] lg:max-w-none hidden sm:block">{title}</h1>}
        </div>

        {/* Global Search - Always on home variant */}
        {variant === "home" && (
          <GlobalSearch 
            isExploreMode={isExploreMode} 
            onModeChange={onModeChange || (() => {})} 
          />
        )}

        {/* User Actions */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <div className="hidden items-center gap-0.5 sm:flex">
            {/* Theme Toggle - Hidden on mobile */}
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Ativar modo claro" : "Ativar modo escuro"}
              className="text-foreground"
            >
              {theme === "dark" ? (
                <Sun className="w-5 h-5" />
              ) : (
                <Moon className="w-5 h-5" />
              )}
            </Button>

            {/* Affiliate Program - Hidden on mobile */}
            {user && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setAffiliateModalOpen(true)}
                title="Programa de Afiliados"
                className="text-foreground"
              >
                <Gift className="w-5 h-5" />
              </Button>
            )}

            {/* Notification Bell - Hidden on mobile */}
            <NotificationBell />

            {/* Direct Messages - Hidden on mobile */}
            {user && <DirectMessagesButton />}
          </div>

          {/* Recording starts production; publishing receives existing content. */}
          {(role === 'creator' || role === 'admin') && (
            <div className="flex items-center gap-2">
              <Button
                asChild
                size="sm"
                className="h-9 w-9 bg-brand p-0 text-white hover:bg-brand/90 lg:w-auto lg:px-4"
              >
                <Link to="/studio/record" aria-label="Gravar" title="Gravar">
                  <CircleDot className="w-4 h-4" />
                  <span className="hidden lg:inline">Gravar</span>
                </Link>
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    aria-label="Publicar"
                    title="Publicar"
                    className="h-9 w-9 p-0 lg:w-auto lg:px-4"
                  >
                    <Plus className="w-4 h-4" />
                    <span className="hidden lg:inline">Publicar</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56 bg-background border-border z-50">
                  {creatorActions.map((action) => (
                    <DropdownMenuItem key={action.url} onClick={() => navigate(action.url)} className="gap-3 cursor-pointer">
                      <action.icon className="w-4 h-4" />
                      <div>
                        <div className="font-medium">{action.title}</div>
                        <div className="text-xs text-muted-foreground">{action.description}</div>
                      </div>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          )}

          {/* User Menu */}
          {user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="text-foreground rounded-full p-0 h-9 w-9">
                  <RewardAvatar placement="header" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <div className="px-2 py-1.5 text-sm">
                  <div className="font-medium">{profile?.display_name || 'Usuário'}</div>
                  <div className="text-xs text-muted-foreground">
                    Plano: {planTitle(currentPlan)} {["fundador", "standard"].includes(currentPlan) && <FounderBadge />} • Estudos: {limitText}
                  </div>
                </div>
                <DropdownMenuSeparator />
                {/* Mobile-only items */}
                <DropdownMenuItem onClick={toggleTheme} className="cursor-pointer sm:hidden">
                  {theme === "dark" ? <Sun className="w-4 h-4 mr-2" /> : <Moon className="w-4 h-4 mr-2" />}
                  {theme === "dark" ? "Modo Claro" : "Modo Escuro"}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setAffiliateModalOpen(true)} className="cursor-pointer sm:hidden">
                  <Gift className="w-4 h-4 mr-2" />
                  Programa de Afiliados
                </DropdownMenuItem>
                <DropdownMenuSeparator className="sm:hidden" />
                {(role === 'creator' || role === 'admin') && profile?.creator_channel_name && (
                  <DropdownMenuItem onClick={() => navigate(`/@${profile.creator_channel_name}`)} className="cursor-pointer">
                    <User className="w-4 h-4 mr-2" />
                    Meu Perfil Público
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onClick={() => navigate("/conta")} className="cursor-pointer">
                  <Settings className="w-4 h-4 mr-2" />
                  Configurações
                </DropdownMenuItem>
                {(role === 'creator' || role === 'admin') && variant === "home" && (
                  <DropdownMenuItem onClick={() => navigate("/studio")} className="cursor-pointer">
                    <BookOpen className="w-4 h-4 mr-2" />
                    Studio
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={signOut} className="cursor-pointer text-destructive">
                  <LogOut className="w-4 h-4 mr-2" />
                  Sair
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Button size="sm" onClick={() => navigate("/auth")} className="gap-1 sm:gap-2 px-2 sm:px-4">
              <LogIn className="w-4 h-4" />
              <span className="hidden sm:inline">Entrar</span>
            </Button>
          )}
        </div>
      </div>

      {user && (
        <AffiliateModal
          open={affiliateModalOpen}
          onOpenChange={setAffiliateModalOpen}
        />
      )}
    </header>
  );
}
