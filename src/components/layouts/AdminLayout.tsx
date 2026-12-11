import {
  BookOpen,
  BookOpenCheck,
  Building2,
  CalendarRange,
  CalendarCheck,
  Camera,
  ClipboardCheck,
  FileSpreadsheet,
  GraduationCap,
  LayoutDashboard,
  Printer,
  Users,
} from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import WorkspaceSidebarLayout, {
  type SidebarNavGroup,
} from "@/components/layouts/WorkspaceSidebarLayout";

const adminGroups: SidebarNavGroup[] = [
  {
    titleId: "Administrasi Sekolah",
    titleEn: "School Admin",
    items: [
      {
        to: "/admin/dashboard",
        labelId: "Dasbor Admin",
        labelEn: "Admin Dashboard",
        icon: LayoutDashboard,
      },
      {
        to: "/admin/profil-sekolah",
        labelId: "Profil Sekolah",
        labelEn: "School Profile",
        icon: Building2,
      },
      {
        to: "/admin/absensi",
        labelId: "Absensi Manual",
        labelEn: "Attendance",
        icon: CalendarCheck,
      },
      {
        to: "/admin/siswa",
        labelId: "Data Siswa",
        labelEn: "Students",
        icon: GraduationCap,
      },
      {
        to: "/admin/kurikulum",
        labelId: "Kurikulum & Indikator",
        labelEn: "Curriculum Indicators",
        icon: BookOpenCheck,
      },
      {
        to: "/admin/pengguna",
        labelId: "Pengguna & Wali",
        labelEn: "Users & Guardians",
        icon: Users,
      },
      {
        to: "/admin/periode",
        labelId: "Periode & Kelas",
        labelEn: "Periods & Classes",
        icon: CalendarRange,
      },
      {
        to: "/admin/kegiatan-wali",
        labelId: "Kegiatan & Presensi Wali",
        labelEn: "Parent Events & Points",
        icon: CalendarCheck,
      },
      {
        to: "/admin/cetak-label",
        labelId: "Cetak Label & Pas Foto",
        labelEn: "Print Labels & Photos",
        icon: Printer,
      },
    ],
  },
  {
    titleId: "Supervisi Guru",
    titleEn: "Assessment Supervision",
    items: [
      {
        to: "/guru/dashboard",
        labelId: "Dasbor Guru",
        labelEn: "Teacher Dashboard",
        icon: LayoutDashboard,
      },
      {
        to: "/guru/ceklis-asesmen",
        labelId: "Ceklis Asesmen",
        labelEn: "Development Checklist",
        icon: ClipboardCheck,
      },
      {
        to: "/guru/penilaian",
        labelId: "Penilaian Rapor",
        labelEn: "Semester Report",
        icon: FileSpreadsheet,
      },
      {
        to: "/guru/portofolio",
        labelId: "Portofolio Foto",
        labelEn: "Photo Portfolio",
        icon: Camera,
      },
      {
        to: "/guru/rapor-preview",
        labelId: "Pratinjau Rapor",
        labelEn: "Report Preview",
        icon: BookOpen,
      },
    ],
  },
];

export default function AdminLayout() {
  return (
    <WorkspaceSidebarLayout
      workspaceTitleId="Ruang Admin"
      workspaceTitleEn="Admin Workspace"
      groups={adminGroups}
      headerExtra={
        <Button
          asChild
          variant="outline"
          size="sm"
          className="rounded-xl border-teal-200 bg-white text-teal-800 hover:bg-teal-50 text-xs"
        >
          <Link to="/orang-tua/beranda">Pratinjau Ortu / Parent View</Link>
        </Button>
      }
    />
  );
}
