import { NavLink, Outlet, useNavigate, Link } from "react-router-dom";
import { Award, BookOpen, CalendarCheck2, Home, LogOut, ShieldCheck, User } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import LogoMark from "@/components/LogoMark";
import InstallPWAButton from "@/components/InstallPWAButton";

const parentNav = [
  {
    to: "/orang-tua/beranda",
    labelId: "Beranda",
    labelEn: "Home",
    icon: Home,
  },
  {
    to: "/orang-tua/biodata",
    labelId: "Biodata",
    labelEn: "Profile",
    icon: User,
  },
  {
    to: "/orang-tua/kehadiran",
    labelId: "Kehadiran Anak",
    labelEn: "Attendance & Leave",
    icon: CalendarCheck2,
  },
  {
    to: "/orang-tua/kegiatan",
    labelId: "Kegiatan & Presensi Wali",
    labelEn: "Parent Events",
    icon: Award,
  },
  {
    to: "/orang-tua/rapor",
    labelId: "Rapor Digital",
    labelEn: "Report Card",
    icon: BookOpen,
  },
];

export default function ParentLayout() {
  const { profile, isAdminUser, signOut } = useAuth();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate("/login", { replace: true });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F3] text-slate-900 pb-20 sm:pb-8">
      {/* Clean Top Header */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-teal-900/10 no-print">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <Link to="/orang-tua/beranda" className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-teal-50 border border-teal-100 p-1 flex items-center justify-center shrink-0">
              <LogoMark className="w-7 h-7" imageClassName="w-7 h-7" />
            </div>
            <div className="min-w-0 leading-tight">
              <p className="text-sm font-bold text-slate-900 truncate">
                TK/PAUD Tunas GenQuPa
              </p>
              <p className="text-[11px] text-teal-700 truncate">
                Portal Orang Tua / <span className="italic">Parent Portal</span>
              </p>
            </div>
          </Link>

          {/* Desktop Navigation Pills */}
          <nav className="hidden sm:flex items-center gap-1.5 bg-[#F3EFE6] p-1 rounded-xl">
            {parentNav.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    cn(
                      "flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all",
                      isActive
                        ? "bg-white text-teal-800 shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    )
                  }
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>
                    {item.labelId} / <span className="italic">{item.labelEn}</span>
                  </span>
                </NavLink>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <InstallPWAButton />
            {isAdminUser && (
              <Button
                asChild
                variant="outline"
                size="sm"
                className="hidden sm:inline-flex rounded-xl border-teal-200 text-teal-800 text-xs"
              >
                <Link to="/admin/dashboard">
                  <ShieldCheck className="h-3.5 w-3.5 mr-1" />
                  Admin
                </Link>
              </Button>
            )}
            <span className="hidden md:inline text-xs font-medium text-slate-600 max-w-[140px] truncate">
              {profile?.name || "Wali Murid"}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleSignOut}
              className="rounded-xl text-slate-600 hover:text-red-600 hover:bg-red-50"
              aria-label="Keluar / Sign Out"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline ml-1.5 text-xs">Keluar</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-5 sm:py-7 print:max-w-none print:p-0">
        <Outlet />
      </main>

      {/* Mobile-First Bottom Navigation */}
      <nav className="sm:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-teal-900/10 px-4 py-2 flex items-center justify-around no-print">
        {parentNav.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  "flex flex-col items-center gap-0.5 px-4 py-1.5 rounded-xl text-[11px] font-semibold transition-colors",
                  isActive
                    ? "text-teal-700 bg-teal-50"
                    : "text-slate-500 hover:text-slate-800"
                )
              }
            >
              <Icon className="h-5 w-5" />
              <span>
                {item.labelId} / {item.labelEn}
              </span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
