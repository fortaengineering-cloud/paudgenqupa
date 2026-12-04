import type { ReactNode } from "react";
import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import { ExternalLink, Info, LogOut, ShieldAlert } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { getDefaultRouteForRole } from "@/lib/auth";
import type { AppRole } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface ProtectedRouteProps {
  allowedRoles: AppRole[];
  children?: ReactNode;
}

export function PpdbAccessNotice() {
  const { signOut } = useAuth();

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#FAF8F3] geometric-watermark p-4">
      <Card className="max-w-md w-full border-teal-900/10 shadow-lg rounded-2xl bg-white">
        <CardHeader className="text-center space-y-2">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700">
            <Info className="h-6 w-6" />
          </div>
          <CardTitle className="text-lg text-slate-900">
            Portal Akademik TK/PAUD / Academic Portal Only
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-center text-sm text-slate-600">
          <p>
            Akun Anda terdaftar sebagai <strong>Admin PPDB</strong> (<code className="text-xs bg-slate-100 px-1.5 py-0.5 rounded">admin_ppdb</code>).
            Portal ini dikhususkan untuk akademik, asesmen, dan rapor digital TK/PAUD Tunas GenQuPa.
          </p>
          <p className="text-xs text-slate-500">
            Your account is assigned to PPDB Admissions. Please use the PPDB portal for admissions management.
          </p>
          <div className="flex flex-col gap-2 pt-2">
            <Button asChild className="w-full rounded-xl bg-teal-600 hover:bg-teal-700 text-white">
              <Link to="/ppdb-admin">
                <ExternalLink className="h-4 w-4 mr-2" />
                Ke Admin PPDB / Go to PPDB Admin
              </Link>
            </Button>
            <Button
              variant="outline"
              onClick={signOut}
              className="w-full rounded-xl border-teal-200 text-slate-700"
            >
              <LogOut className="h-4 w-4 mr-2" />
              Keluar / Sign Out
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function ProtectedRoute({
  allowedRoles,
  children,
}: ProtectedRouteProps) {
  const { user, roles, primaryRole, loading, hasRole, signOut } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#FAF8F3] geometric-watermark p-6">
        <div className="relative flex items-center justify-center w-16 h-16">
          <div className="absolute inset-0 rounded-2xl border-2 border-teal-500/30 rotate-45 animate-pulse" />
          <div className="w-8 h-8 rounded-lg border-2 border-teal-600 animate-spin" />
        </div>
        <p className="mt-5 text-sm font-medium text-slate-700">
          Memuat sesi... / Loading session...
        </p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (roles.length === 0) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF8F3] geometric-watermark p-4">
        <Card className="max-w-md w-full border-teal-900/10 shadow-lg rounded-2xl">
          <CardHeader className="text-center space-y-2">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <CardTitle className="text-lg text-slate-800">
              Akses Belum Ditetapkan / Role Not Assigned
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-center text-sm text-slate-600">
            <p>
              Akun Anda belum memiliki peran (<code className="text-xs bg-slate-100 px-1.5 py-0.5 rounded">user_roles</code>).
              Silakan hubungi Admin TK/PAUD Tunas GenQuPa.
            </p>
            <Button
              variant="outline"
              onClick={signOut}
              className="w-full border-teal-200 text-slate-700"
            >
              <LogOut className="h-4 w-4 mr-2" />
              Keluar / Sign Out
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (primaryRole === "admin_ppdb" && !hasRole(allowedRoles)) {
    return <PpdbAccessNotice />;
  }

  if (!hasRole(allowedRoles)) {
    return <Navigate to={getDefaultRouteForRole(primaryRole)} replace />;
  }

  return children ? <>{children}</> : <Outlet />;
}
