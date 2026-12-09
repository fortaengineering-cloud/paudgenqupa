import { useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  ChevronLeft,
  ChevronRight,
  LogOut,
  Menu,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import LogoMark from "@/components/LogoMark";

export interface SidebarNavItem {
  to: string;
  labelId: string;
  labelEn: string;
  icon: LucideIcon;
}

export interface SidebarNavGroup {
  titleId: string;
  titleEn: string;
  items: SidebarNavItem[];
}

interface WorkspaceSidebarLayoutProps {
  workspaceTitleId: string;
  workspaceTitleEn: string;
  groups: SidebarNavGroup[];
  headerExtra?: ReactNode;
}

export default function WorkspaceSidebarLayout({
  workspaceTitleId,
  workspaceTitleEn,
  groups,
  headerExtra,
}: WorkspaceSidebarLayoutProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { profile, user, primaryRole, signOut } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    const updateOffset = () => {
      const isDesktop = window.innerWidth >= 1024;
      const offset = isDesktop ? (collapsed ? "74px" : "272px") : "0px";
      document.documentElement.style.setProperty("--app-sidebar-offset", offset);
    };
    updateOffset();
    window.addEventListener("resize", updateOffset);
    return () => {
      window.removeEventListener("resize", updateOffset);
      document.documentElement.style.setProperty("--app-sidebar-offset", "0px");
    };
  }, [collapsed]);

  const handleSignOut = async () => {
    await signOut();
    navigate("/login", { replace: true });
  };

  const SidebarInner = ({ isMobile = false }: { isMobile?: boolean }) => (
    <div className="flex flex-col h-full bg-[#0F4C4C] text-[#FBF9F4]">
      {/* Brand */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
        <Link
          to={groups[0]?.items[0]?.to || "/"}
          className="flex items-center gap-3 min-w-0"
          onClick={() => isMobile && setMobileOpen(false)}
        >
          <div className="w-9 h-9 rounded-xl bg-white/95 p-1 flex items-center justify-center shrink-0">
            <LogoMark className="w-7 h-7" imageClassName="w-7 h-7" />
          </div>
          {(!collapsed || isMobile) && (
            <div className="min-w-0">
              <p className="text-sm font-bold truncate text-white">Tunas GenQuPa</p>
              <p className="text-[11px] text-teal-200/80 truncate">
                {workspaceTitleId} / {workspaceTitleEn}
              </p>
            </div>
          )}
        </Link>

        {!isMobile && (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="p-1.5 rounded-lg text-teal-200 hover:text-white hover:bg-white/10 transition-colors"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        )}
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {groups.map((group) => (
          <div key={group.titleEn} className="space-y-1.5">
            {(!collapsed || isMobile) && (
              <p className="px-3 text-[10px] font-semibold uppercase tracking-wider text-teal-200/60">
                {group.titleId} / {group.titleEn}
              </p>
            )}
            <div className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => isMobile && setMobileOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        "flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-all",
                        isActive
                          ? "bg-teal-500/25 text-white font-semibold border border-teal-400/30 shadow-sm"
                          : "text-teal-100/80 hover:bg-white/10 hover:text-white",
                        collapsed && !isMobile && "justify-center px-2"
                      )
                    }
                    title={collapsed && !isMobile ? `${item.labelId} / ${item.labelEn}` : undefined}
                  >
                    <Icon className="h-4 w-4 shrink-0 text-teal-300" />
                    {(!collapsed || isMobile) && (
                      <div className="min-w-0 leading-tight">
                        <div className="truncate">{item.labelId}</div>
                        <div className="text-[11px] text-teal-200/70 italic truncate">
                          {item.labelEn}
                        </div>
                      </div>
                    )}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Footer User */}
      <div className="p-3 border-t border-white/10 space-y-2">
        {(!collapsed || isMobile) && (
          <div className="px-3 py-2 rounded-xl bg-white/5 border border-white/10">
            <p className="text-xs font-semibold text-white truncate">
              {profile?.name || user?.email || "Pengguna"}
            </p>
            <p className="text-[11px] text-teal-200/75 uppercase tracking-wide">
              {primaryRole}
            </p>
          </div>
        )}
        <Button
          type="button"
          variant="ghost"
          onClick={handleSignOut}
          className={cn(
            "w-full text-teal-100 hover:text-white hover:bg-red-500/20 justify-start rounded-xl",
            collapsed && !isMobile && "justify-center px-2"
          )}
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {(!collapsed || isMobile) && (
            <span className="ml-2 text-xs font-medium">Keluar / Sign Out</span>
          )}
        </Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#FAF8F3] text-slate-900">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "hidden lg:block shrink-0 transition-all duration-200 border-r border-teal-950/10 no-print",
          collapsed ? "w-[74px]" : "w-68 w-[272px]"
        )}
      >
        <div className="sticky top-0 h-screen">
          <SidebarInner />
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-[#FAF8F3]/90 backdrop-blur-md border-b border-teal-900/10 px-4 sm:px-6 flex items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  className="lg:hidden rounded-xl border-teal-900/15 bg-white"
                  aria-label="Open menu"
                >
                  <Menu className="h-5 w-5 text-slate-700" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="p-0 w-72 border-0">
                <SidebarInner isMobile />
              </SheetContent>
            </Sheet>

            <div className="min-w-0">
              <p className="text-xs font-semibold text-teal-700 truncate">
                TK/PAUD Tunas GenQuPa • edu-tunas.genqupa.com
              </p>
              <p className="text-sm font-bold text-slate-800 truncate">
                {workspaceTitleId} / {workspaceTitleEn}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">{headerExtra}</div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto print:max-w-none print:p-0">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
