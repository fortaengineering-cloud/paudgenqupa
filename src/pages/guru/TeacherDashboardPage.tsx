import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BookOpen,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileSpreadsheet,
  KeyRound,
  Loader2,
  QrCode,
  School,
  UserCheck,
  Users,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useTeacherScope } from "@/hooks/useTeacherScope";
import { toast } from "@/hooks/use-toast";
import { BilingualHeading } from "@/components/shared/BilingualHeading";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ReportTerm, SchoolClass } from "@/types/database";

export default function TeacherDashboardPage() {
  const { isRestrictedTeacher, filterClasses, filterStudents } = useTeacherScope();
  const [pwOpen, setPwOpen] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [savingPw, setSavingPw] = useState(false);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.trim().length < 6) {
      toast({
        title: "Password minimal 6 karakter",
        variant: "destructive",
      });
      return;
    }
    setSavingPw(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword.trim() });
      if (error) throw error;
      toast({
        title: "Password Berhasil Diubah",
        description: "Silakan gunakan password baru saat login berikutnya.",
      });
      setNewPassword("");
      setPwOpen(false);
    } catch (err) {
      toast({
        title: "Gagal mengganti password",
        description: err instanceof Error ? err.message : "Terjadi kesalahan.",
        variant: "destructive",
      });
    } finally {
      setSavingPw(false);
    }
  };

  const { data, isLoading } = useQuery({
    queryKey: ["teacher-dashboard-overview", isRestrictedTeacher],
    queryFn: async () => {
      const [classesRes, enrollmentsRes, studentsRes, activeTermRes, reportsRes, sessionsRes] =
        await Promise.all([
          supabase.from("classes").select("*").order("name", { ascending: true }),
          supabase.from("enrollments").select("student_id, class_id").eq("status", "active"),
          supabase.from("students").select("*").eq("status", "active"),
          supabase
            .from("report_terms")
            .select("*")
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
          supabase.from("student_reports").select("student_id, term_id, status"),
          supabase
            .from("student_checklist_sessions")
            .select("id, student_id, assessment_date, students(full_name)")
            .order("assessment_date", { ascending: false })
            .limit(10),
        ]);

      const allClasses = (classesRes.data ?? []) as SchoolClass[];
      const allEnrollments = enrollmentsRes.data ?? [];
      const allStudents = studentsRes.data ?? [];

      const classes = filterClasses(allClasses);
      const allowedClassIds = new Set(classes.map((c) => c.id));
      const enrollments = isRestrictedTeacher
        ? allEnrollments.filter((e) => allowedClassIds.has(e.class_id))
        : allEnrollments;

      const scopedStudents = filterStudents(allStudents as never[], allEnrollments, classes);
      const scopedStudentIds = new Set(scopedStudents.map((s) => s.id));

      const activeTerm = activeTermRes.data as ReportTerm | null;
      const reports = reportsRes.data ?? [];

      const activeStudentIds = new Set(
        enrollments
          .map((e) => e.student_id)
          .filter((id) => !isRestrictedTeacher || scopedStudentIds.has(id))
      );
      const termReports = activeTerm
        ? reports.filter((r) => r.term_id === activeTerm.id)
        : reports;

      const publishedSet = new Set(
        termReports
          .filter(
            (r) =>
              r.status === "published" &&
              r.student_id &&
              activeStudentIds.has(r.student_id)
          )
          .map((r) => r.student_id as string)
      );
      const pendingCount = Array.from(activeStudentIds).filter(
        (id) => !publishedSet.has(id)
      ).length;

      const studentsPerClass: Record<string, number> = {};
      for (const e of enrollments) {
        studentsPerClass[e.class_id] = (studentsPerClass[e.class_id] || 0) + 1;
      }

      const filteredSessions = (sessionsRes.data ?? []).filter(
        (s) => !isRestrictedTeacher || (s.student_id && scopedStudentIds.has(s.student_id))
      );

      return {
        classes,
        studentsPerClass,
        activeTerm,
        totalEnrolled: activeStudentIds.size,
        publishedCount: publishedSet.size,
        pendingCount,
        recentSessions: filteredSessions.slice(0, 5) as Array<{
          id: string;
          student_id: string | null;
          assessment_date: string;
          students?: { full_name: string } | null;
        }>,
      };
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <BilingualHeading
          idText="Dasbor Guru"
          enText="Teacher Dashboard"
          subtitleId="Pantau kelas aktif, asesmen tertunda, dan akses cepat input nilai"
          subtitleEn="Active classes, pending assessments & quick input actions"
        />
        {data?.activeTerm && (
          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPwOpen(true)}
              className="rounded-xl border-teal-200 text-teal-800 hover:bg-teal-50 text-xs"
            >
              <KeyRound className="h-3.5 w-3.5 mr-1.5" />
              Ganti Password
            </Button>
            <Badge className="bg-teal-100 text-teal-800 border border-teal-200 px-3 py-1 rounded-full text-xs w-fit">
              {data.activeTerm.title}
            </Badge>
          </div>
        )}
      </div>

      {/* Quick Action Buttons */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
        <Link to="/guru/absensi-guru" className="group">
          <Card className="montessori-card hover:border-teal-400 transition-all h-full">
            <CardContent className="p-3 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-2 sm:gap-3 text-center sm:text-left">
              <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-3.5">
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700 shrink-0">
                  <UserCheck className="h-6 w-6 sm:h-7 sm:w-7" />
                </div>
                <div>
                  <p className="font-bold text-slate-900 text-xs sm:text-sm leading-tight">Absensi Guru</p>
                  <p className="hidden sm:block text-xs text-slate-500">Teacher Attendance</p>
                </div>
              </div>
              <ArrowRight className="hidden sm:block h-4 w-4 text-slate-400 group-hover:text-teal-600 transition-colors" />
            </CardContent>
          </Card>
        </Link>

        <Link to="/guru/absensi-murid" className="group">
          <Card className="montessori-card hover:border-teal-400 transition-all h-full">
            <CardContent className="p-3 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-2 sm:gap-3 text-center sm:text-left">
              <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-3.5">
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
                  <QrCode className="h-6 w-6 sm:h-7 sm:w-7" />
                </div>
                <div>
                  <p className="font-bold text-slate-900 text-xs sm:text-sm leading-tight">Absensi Murid</p>
                  <p className="hidden sm:block text-xs text-slate-500">Student QR Attendance</p>
                </div>
              </div>
              <ArrowRight className="hidden sm:block h-4 w-4 text-slate-400 group-hover:text-teal-600 transition-colors" />
            </CardContent>
          </Card>
        </Link>

        <Link to="/guru/ceklis-asesmen" className="group">
          <Card className="montessori-card hover:border-teal-400 transition-all h-full">
            <CardContent className="p-3 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-2 sm:gap-3 text-center sm:text-left">
              <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-3.5">
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700 shrink-0">
                  <ClipboardCheck className="h-6 w-6 sm:h-7 sm:w-7" />
                </div>
                <div>
                  <p className="font-bold text-slate-900 text-xs sm:text-sm leading-tight">Ceklis Asesmen</p>
                  <p className="hidden sm:block text-xs text-slate-500">15-Indicator Checklist</p>
                </div>
              </div>
              <ArrowRight className="hidden sm:block h-4 w-4 text-slate-400 group-hover:text-teal-600 transition-colors" />
            </CardContent>
          </Card>
        </Link>

        <Link to="/guru/penilaian" className="group">
          <Card className="montessori-card hover:border-teal-400 transition-all h-full">
            <CardContent className="p-3 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-2 sm:gap-3 text-center sm:text-left">
              <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-3.5">
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700 shrink-0">
                  <FileSpreadsheet className="h-6 w-6 sm:h-7 sm:w-7" />
                </div>
                <div>
                  <p className="font-bold text-slate-900 text-xs sm:text-sm leading-tight">Penilaian Rapor</p>
                  <p className="hidden sm:block text-xs text-slate-500">Full Semester Report</p>
                </div>
              </div>
              <ArrowRight className="hidden sm:block h-4 w-4 text-slate-400 group-hover:text-teal-600 transition-colors" />
            </CardContent>
          </Card>
        </Link>

        <Link to="/guru/portofolio" className="group">
          <Card className="montessori-card hover:border-teal-400 transition-all h-full">
            <CardContent className="p-3 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-2 sm:gap-3 text-center sm:text-left">
              <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-3.5">
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700 shrink-0">
                  <Camera className="h-6 w-6 sm:h-7 sm:w-7" />
                </div>
                <div>
                  <p className="font-bold text-slate-900 text-xs sm:text-sm leading-tight">Unggah Portofolio</p>
                  <p className="hidden sm:block text-xs text-slate-500">Student Photo Portfolio</p>
                </div>
              </div>
              <ArrowRight className="hidden sm:block h-4 w-4 text-slate-400 group-hover:text-teal-600 transition-colors" />
            </CardContent>
          </Card>
        </Link>

        <Link to="/guru/rapor-preview" className="group">
          <Card className="montessori-card hover:border-teal-400 transition-all h-full">
            <CardContent className="p-3 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-2 sm:gap-3 text-center sm:text-left">
              <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-3.5">
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700 shrink-0">
                  <BookOpen className="h-6 w-6 sm:h-7 sm:w-7" />
                </div>
                <div>
                  <p className="font-bold text-slate-900 text-xs sm:text-sm leading-tight">Pratinjau Rapor</p>
                  <p className="hidden sm:block text-xs text-slate-500 italic">Official Report Preview</p>
                </div>
              </div>
              <ArrowRight className="hidden sm:block h-4 w-4 text-slate-400 group-hover:text-teal-600 transition-colors" />
            </CardContent>
          </Card>
        </Link>
      </div>

      {/* Assessment Summary + Classes */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="montessori-card lg:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-bold text-slate-800 flex items-center gap-2">
              <School className="h-4 w-4 text-teal-700" />
              Kelas Aktif / Active Classes
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {isLoading ? (
              <p className="text-sm text-slate-500">Memuat kelas... / Loading...</p>
            ) : (data?.classes ?? []).length === 0 ? (
              <p className="text-sm text-slate-500">Belum ada kelas aktif / No classes yet.</p>
            ) : (
              (data?.classes ?? []).map((cls) => (
                <div
                  key={cls.id}
                  className="p-4 rounded-xl border border-teal-900/10 bg-[#FAF8F3] flex items-center justify-between"
                >
                  <div>
                    <p className="font-semibold text-slate-900 text-sm">{cls.name}</p>
                    <p className="text-xs text-slate-500">
                      {cls.level || "PAUD"} • {cls.homeroom_teacher || "Wali Kelas"}
                    </p>
                  </div>
                  <Badge variant="outline" className="bg-white border-teal-200 text-teal-800">
                    <Users className="h-3 w-3 mr-1" />
                    {data?.studentsPerClass[cls.id] ?? 0}
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="montessori-card">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-bold text-slate-800">
              Status Penilaian / Assessment Status
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Clock className="h-4 w-4 text-amber-700" />
                <div>
                  <p className="text-xs font-semibold text-amber-900">Belum Terbit / Pending</p>
                  <p className="text-[11px] text-amber-700">Rapor semester aktif</p>
                </div>
              </div>
              <span className="text-xl font-bold text-amber-900">
                {isLoading ? "—" : data?.pendingCount ?? 0}
              </span>
            </div>

            <div className="p-3.5 rounded-xl bg-teal-50/70 border border-teal-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-teal-700" />
                <div>
                  <p className="text-xs font-semibold text-teal-900">Sudah Terbit / Published</p>
                  <p className="text-[11px] text-teal-700">Dari {data?.totalEnrolled ?? 0} siswa</p>
                </div>
              </div>
              <span className="text-xl font-bold text-teal-900">
                {isLoading ? "—" : data?.publishedCount ?? 0}
              </span>
            </div>

            <div className="pt-2 border-t border-slate-100 space-y-2">
              <p className="text-xs font-semibold text-slate-600">
                Ceklis Terbaru / Recent Checklists
              </p>
              {(data?.recentSessions ?? []).length === 0 ? (
                <p className="text-xs text-slate-400">Belum ada sesi ceklis / No sessions yet.</p>
              ) : (
                (data?.recentSessions ?? []).map((s) => (
                  <div key={s.id} className="text-xs flex items-center justify-between text-slate-600">
                    <span className="truncate font-medium">
                      {s.students?.full_name || "Siswa"}
                    </span>
                    <span className="text-slate-400 shrink-0 ml-2">{s.assessment_date}</span>
                  </div>
                ))
              )}
              <Button asChild size="sm" variant="outline" className="w-full rounded-xl mt-2">
                <Link to="/guru/ceklis-asesmen">Buka Ceklis / Open Checklist</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <Dialog open={pwOpen} onOpenChange={setPwOpen}>
        <DialogContent className="rounded-2xl max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-base flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-teal-600" />
              Ganti Password Akun Guru
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleChangePassword} className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Password Baru (minimal 6 karakter)</Label>
              <Input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Masukkan password baru..."
                className="rounded-xl"
                required
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setPwOpen(false)}
                className="rounded-xl"
              >
                Batal
              </Button>
              <Button
                type="submit"
                disabled={savingPw}
                className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white"
              >
                {savingPw && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
                Simpan Password
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
