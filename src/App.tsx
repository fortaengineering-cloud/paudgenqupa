import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { PwaInstallPrompt } from "@/components/PwaInstallPrompt";
import { ForceUpdateButton } from "@/components/shared/ForceUpdateButton";
import { AppUpdateBanner } from "@/components/shared/AppUpdateBanner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AuthProvider } from "@/hooks/useAuth";
import ProtectedRoute, { PpdbAccessNotice } from "@/components/auth/ProtectedRoute";
import AdminLayout from "@/components/layouts/AdminLayout";
import TeacherLayout from "@/components/layouts/TeacherLayout";
import ParentLayout from "@/components/layouts/ParentLayout";

import Index from "./pages/Index";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import PPDBForm from "./pages/PPDBForm";
import AdminPage from "./pages/AdminPage";
import NotFound from "./pages/NotFound";

import AdminDashboardPage from "./pages/admin/AdminDashboardPage";
import AdminStudentsPage from "./pages/admin/AdminStudentsPage";
import AdminCurriculumPage from "./pages/admin/AdminCurriculumPage";
import AdminSchoolProfilePage from "./pages/admin/AdminSchoolProfilePage";
import AdminAttendancePage from "./pages/admin/AdminAttendancePage";
import AdminUsersPage from "./pages/admin/AdminUsersPage";
import AdminPeriodsPage from "./pages/admin/AdminPeriodsPage";
import AdminKegiatanWaliPage from "./pages/admin/AdminKegiatanWaliPage";
import AdminPrintLabelsPage from "./pages/admin/AdminPrintLabelsPage";

import TeacherDashboardPage from "./pages/guru/TeacherDashboardPage";
import TeacherChecklistPage from "./pages/guru/TeacherChecklistPage";
import TeacherReportFormPage from "./pages/guru/TeacherReportFormPage";
import TeacherPortfolioPage from "./pages/guru/TeacherPortfolioPage";
import TeacherReportPreviewPage from "./pages/guru/TeacherReportPreviewPage";
import TeacherAttendancePage from "./pages/guru/TeacherAttendancePage";
import StudentQrAttendancePage from "./pages/guru/StudentQrAttendancePage";

import ParentHomePage from "./pages/orang-tua/ParentHomePage";
import ParentBiodataPage from "./pages/orang-tua/ParentBiodataPage";
import ParentAttendancePage from "./pages/orang-tua/ParentAttendancePage";
import ParentKegiatanWaliPage from "./pages/orang-tua/ParentKegiatanWaliPage";
import ParentReportPage from "./pages/orang-tua/ParentReportPage";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
    },
  },
});

function ScrollPersistence() {
  const { pathname, search } = useLocation();
  const key = `scroll:${pathname}${search}`;

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(key);
      if (saved) {
        const y = Number(saved);
        if (!Number.isNaN(y) && y > 0) {
          const timer = setTimeout(() => window.scrollTo(0, y), 120);
          return () => clearTimeout(timer);
        }
      }
    } catch {
      // Ignore storage errors in restricted WebViews
    }
  }, [key]);

  useEffect(() => {
    let ticking = false;
    const saveScroll = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(() => {
          try {
            sessionStorage.setItem(key, String(window.scrollY));
          } catch {
            // Ignore storage errors in restricted WebViews
          }
          ticking = false;
        });
      }
    };
    window.addEventListener("scroll", saveScroll, { passive: true });
    window.addEventListener("beforeunload", saveScroll);
    return () => {
      window.removeEventListener("scroll", saveScroll);
      window.removeEventListener("beforeunload", saveScroll);
    };
  }, [key]);

  return null;
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <AuthProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter
          future={{
            v7_startTransition: true,
            v7_relativeSplatPath: true,
          }}
        >
          <ScrollPersistence />
          <Routes>
            {/* Public Routes */}
            <Route path="/" element={<Index />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/admin/login" element={<Navigate to="/login" replace />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/daftar-ppdb" element={<PPDBForm />} />
            <Route path="/akses-ppdb" element={<PpdbAccessNotice />} />

            {/* PPDB Admin Workspace (/ppdb-admin) */}
            <Route element={<ProtectedRoute allowedRoles={["admin_ppdb", "admin"]} />}>
              <Route path="/ppdb-admin" element={<AdminPage />} />
            </Route>

            {/* Admin Workspace (/admin/*) */}
            <Route element={<ProtectedRoute allowedRoles={["admin", "admin_tk"]} />}>
              <Route path="/admin" element={<AdminLayout />}>
                <Route index element={<Navigate to="/admin/dashboard" replace />} />
                <Route path="dashboard" element={<AdminDashboardPage />} />
                <Route path="siswa" element={<AdminStudentsPage />} />
                <Route path="kurikulum" element={<AdminCurriculumPage />} />
                <Route path="profil-sekolah" element={<AdminSchoolProfilePage />} />
                <Route path="absensi" element={<AdminAttendancePage />} />
                <Route path="pengguna" element={<AdminUsersPage />} />
                <Route path="periode" element={<AdminPeriodsPage />} />
                <Route path="kegiatan-wali" element={<AdminKegiatanWaliPage />} />
                <Route path="cetak-label" element={<AdminPrintLabelsPage />} />
              </Route>
            </Route>

            {/* Teacher Workspace (/guru/*) — accessible by teacher, admin_tk & admin */}
            <Route element={<ProtectedRoute allowedRoles={["teacher", "admin_tk", "admin"]} />}>
              <Route path="/guru" element={<TeacherLayout />}>
                <Route index element={<Navigate to="/guru/dashboard" replace />} />
                <Route path="dashboard" element={<TeacherDashboardPage />} />
                <Route path="ceklis-asesmen" element={<TeacherChecklistPage />} />
                <Route path="penilaian" element={<TeacherReportFormPage />} />
                <Route path="portofolio" element={<TeacherPortfolioPage />} />
                <Route path="rapor-preview" element={<TeacherReportPreviewPage />} />
                <Route path="absensi-guru" element={<TeacherAttendancePage />} />
                <Route path="absensi-murid" element={<StudentQrAttendancePage />} />
                <Route path="rapor-preview/:studentId" element={<TeacherReportPreviewPage />} />
                <Route path="cetak-label" element={<AdminPrintLabelsPage />} />
              </Route>
            </Route>

            {/* Parent Portal (/orang-tua/*) — accessible by parent, admin_tk & admin */}
            <Route element={<ProtectedRoute allowedRoles={["parent", "admin_tk", "admin"]} />}>
              <Route path="/orang-tua" element={<ParentLayout />}>
                <Route index element={<Navigate to="/orang-tua/beranda" replace />} />
                <Route path="beranda" element={<ParentHomePage />} />
                <Route path="biodata" element={<ParentBiodataPage />} />
                <Route path="kehadiran" element={<ParentAttendancePage />} />
                <Route path="kegiatan" element={<ParentKegiatanWaliPage />} />
                <Route path="rapor" element={<ParentReportPage />} />
              </Route>
            </Route>

            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
        <PwaInstallPrompt />
        <ForceUpdateButton />
        <AppUpdateBanner />
      </AuthProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
