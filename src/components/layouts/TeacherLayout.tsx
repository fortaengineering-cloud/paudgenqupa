import {
  BookOpen,
  Camera,
  ClipboardCheck,
  FileSpreadsheet,
  LayoutDashboard,
  Printer,
  QrCode,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import WorkspaceSidebarLayout, {
  type SidebarNavGroup,
} from "@/components/layouts/WorkspaceSidebarLayout";

const teacherGroups: SidebarNavGroup[] = [
  {
    titleId: "Ruang Kerja Guru",
    titleEn: "Teacher Workspace",
    items: [
      {
        to: "/guru/dashboard",
        labelId: "Dasbor Guru",
        labelEn: "Teacher Dashboard",
        icon: LayoutDashboard,
      },
      {
        to: "/guru/absensi-guru",
        labelId: "Absensi Guru",
        labelEn: "Teacher Attendance",
        icon: UserCheck,
      },
      {
        to: "/guru/absensi-murid",
        labelId: "Absensi Murid (QR)",
        labelEn: "Student QR Attendance",
        icon: QrCode,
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
      {
        to: "/guru/cetak-label",
        labelId: "Cetak Label & Pas Foto",
        labelEn: "Print Labels & Photos",
        icon: Printer,
      },
    ],
  },
];

export default function TeacherLayout() {
  const { isAdminUser } = useAuth();

  return (
    <WorkspaceSidebarLayout
      workspaceTitleId="Ruang Guru"
      workspaceTitleEn="Teacher Workspace"
      groups={teacherGroups}
      headerExtra={
        isAdminUser ? (
          <Button
            asChild
            variant="outline"
            size="sm"
            className="rounded-xl border-teal-200 bg-white text-teal-800 hover:bg-teal-50 text-xs"
          >
            <Link to="/admin/dashboard">
              <ShieldCheck className="h-3.5 w-3.5 mr-1.5" />
              Ke Admin / Admin
            </Link>
          </Button>
        ) : null
      }
    />
  );
}
