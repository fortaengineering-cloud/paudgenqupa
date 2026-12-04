import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  BookOpenCheck,
  CalendarRange,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  GraduationCap,
  School,
  UserCheck,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { BilingualHeading } from "@/components/shared/BilingualHeading";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { AcademicYear, ReportTerm } from "@/types/database";

interface DashboardStats {
  activeStudents: number;
  totalClasses: number;
  totalTeachers: number;
  publishedReports: number;
  draftReports: number;
  activeYear: AcademicYear | null;
  activeTerm: ReportTerm | null;
  classChart: Array<{ name: string; students: number }>;
}

export default function AdminDashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<{ message: string; code?: string } | null>(null);

  useEffect(() => {
    let active = true;
    const loadStats = async () => {
      setIsLoading(true);
      setFetchError(null);
      try {
        const [
          studentsRes,
          classesRes,
          teachersRes,
          reportsRes,
          activeYearRes,
          activeTermRes,
          enrollmentsRes,
        ] = await Promise.all([
          supabase.from("students").select("id, status").eq("status", "active"),
          supabase.from("classes").select("id, name, level"),
          supabase.from("user_roles").select("id").eq("role", "teacher"),
          supabase.from("student_reports").select("id, status"),
          supabase.from("academic_years").select("*").eq("is_active", true).maybeSingle(),
          supabase
            .from("report_terms")
            .select("*")
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
          supabase.from("enrollments").select("class_id").eq("status", "active"),
        ]);

        const firstError =
          studentsRes.error ||
          classesRes.error ||
          teachersRes.error ||
          reportsRes.error ||
          activeYearRes.error ||
          activeTermRes.error ||
          enrollmentsRes.error;

        if (firstError) {
          console.error("[AdminDashboard] Supabase error:", firstError);
          if (active) {
            setFetchError({ message: firstError.message, code: firstError.code });
          }
        }

        const classes = classesRes.data ?? [];
        const enrollments = enrollmentsRes.data ?? [];
        const reports = reportsRes.data ?? [];

        const countByClass: Record<string, number> = {};
        for (const e of enrollments) {
          countByClass[e.class_id] = (countByClass[e.class_id] || 0) + 1;
        }

        const classChart = classes.map((c) => ({
          name: c.name,
          students: countByClass[c.id] || 0,
        }));

        const publishedReports = reports.filter((r) => r.status === "published").length;
        const draftReports = reports.filter((r) => r.status === "draft").length;

        if (active) {
          setStats({
            activeStudents: studentsRes.data?.length ?? 0,
            totalClasses: classes.length,
            totalTeachers: teachersRes.data?.length ?? 0,
            publishedReports,
            draftReports,
            activeYear: activeYearRes.data as AcademicYear | null,
            activeTerm: activeTermRes.data as ReportTerm | null,
            classChart,
          });
        }
      } catch (err: unknown) {
        console.error("[AdminDashboard] Unexpected error:", err);
        if (active) {
          setFetchError({
            message: err instanceof Error ? err.message : "Gagal memuat statistik dasbor.",
          });
        }
      } finally {
        if (active) setIsLoading(false);
      }
    };

    loadStats();
    return () => {
      active = false;
    };
  }, []);

  const statCards = [
    {
      titleId: "Siswa Aktif",
      titleEn: "Active Students",
      value: stats?.activeStudents ?? 0,
      icon: GraduationCap,
      accent: "bg-teal-50 text-teal-700 border-teal-200",
    },
    {
      titleId: "Total Kelas",
      titleEn: "Total Classes",
      value: stats?.totalClasses ?? 0,
      icon: School,
      accent: "bg-amber-50 text-amber-700 border-amber-200",
    },
    {
      titleId: "Guru Aktif",
      titleEn: "Active Teachers",
      value: stats?.totalTeachers ?? 0,
      icon: UserCheck,
      accent: "bg-teal-50 text-teal-700 border-teal-200",
    },
    {
      titleId: "Rapor Terbit",
      titleEn: "Published Reports",
      value: stats?.publishedReports ?? 0,
      icon: FileCheck2,
      accent: "bg-teal-50 text-teal-800 border-teal-200",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <BilingualHeading
          idText="Dasbor Admin"
          enText="Admin Dashboard"
          subtitleId="Ringkasan data sekolah TK/PAUD Tunas GenQuPa"
          subtitleEn="School-wide overview & assessment supervision"
        />

        <div className="flex flex-wrap items-center gap-2">
          {stats?.activeYear ? (
            <Badge className="bg-teal-100 text-teal-800 border border-teal-200 hover:bg-teal-100 px-3 py-1 rounded-full text-xs">
              TA: {stats.activeYear.name}
            </Badge>
          ) : null}
          {stats?.activeTerm ? (
            <Badge className="bg-amber-100 text-amber-900 border border-amber-200 hover:bg-amber-100 px-3 py-1 rounded-full text-xs">
              {stats.activeTerm.title}
            </Badge>
          ) : null}
        </div>
      </div>

      {fetchError && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 flex items-start gap-3 text-sm">
          <AlertCircle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">
              Gagal memuat data dasbor {fetchError.code ? `(Kode: ${fetchError.code})` : ""}
            </p>
            <p className="text-xs mt-0.5">{fetchError.message}</p>
          </div>
        </div>
      )}

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.titleEn} className="montessori-card">
              <CardContent className="p-5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-slate-500">
                    {item.titleId} / {item.titleEn}
                  </p>
                  <p className="text-3xl font-bold text-slate-900 mt-1">
                    {isLoading ? "—" : item.value}
                  </p>
                </div>
                <div
                  className={`w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 ${item.accent}`}
                >
                  <Icon className="h-6 w-6" />
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Chart + Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="montessori-card lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-bold text-slate-800">
              Sebaran Siswa per Kelas / Students per Class
            </CardTitle>
          </CardHeader>
          <CardContent className="h-72 pt-2">
            {stats?.classChart && stats.classChart.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.classChart} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#475569" }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#475569" }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: "12px",
                      border: "1px solid #CCFBF1",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="students" name="Siswa / Students" fill="#0D9488" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-slate-500">
                Belum ada data kelas atau penempatan siswa / No class enrollment data yet.
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="montessori-card">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-bold text-slate-800">
              Aksi Cepat / Quick Actions
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            <Button
              asChild
              variant="outline"
              className="w-full justify-start rounded-xl border-teal-200 hover:bg-teal-50 h-auto py-3"
            >
              <Link to="/admin/siswa">
                <GraduationCap className="h-4 w-4 mr-3 text-teal-700 shrink-0" />
                <div className="text-left">
                  <div className="text-sm font-semibold text-slate-800">Data Siswa</div>
                  <div className="text-xs text-slate-500">Students Master &amp; Enrollments</div>
                </div>
              </Link>
            </Button>

            <Button
              asChild
              variant="outline"
              className="w-full justify-start rounded-xl border-teal-200 hover:bg-teal-50 h-auto py-3"
            >
              <Link to="/admin/kurikulum">
                <BookOpenCheck className="h-4 w-4 mr-3 text-teal-700 shrink-0" />
                <div className="text-left">
                  <div className="text-sm font-semibold text-slate-800">Kelola Kurikulum</div>
                  <div className="text-xs text-slate-500">Manage Bilingual Indicators</div>
                </div>
              </Link>
            </Button>

            <Button
              asChild
              variant="outline"
              className="w-full justify-start rounded-xl border-teal-200 hover:bg-teal-50 h-auto py-3"
            >
              <Link to="/admin/pengguna">
                <Users className="h-4 w-4 mr-3 text-teal-700 shrink-0" />
                <div className="text-left">
                  <div className="text-sm font-semibold text-slate-800">Pengguna &amp; Wali</div>
                  <div className="text-xs text-slate-500">Roles &amp; Student-Guardian Links</div>
                </div>
              </Link>
            </Button>

            <Button
              asChild
              variant="outline"
              className="w-full justify-start rounded-xl border-teal-200 hover:bg-teal-50 h-auto py-3"
            >
              <Link to="/admin/periode">
                <CalendarRange className="h-4 w-4 mr-3 text-teal-700 shrink-0" />
                <div className="text-left">
                  <div className="text-sm font-semibold text-slate-800">Periode &amp; Kelas</div>
                  <div className="text-xs text-slate-500">Academic Years, Terms &amp; Classes</div>
                </div>
              </Link>
            </Button>

            <Button
              asChild
              className="w-full justify-start rounded-xl bg-teal-600 hover:bg-teal-700 text-white h-auto py-3"
            >
              <Link to="/guru/ceklis-asesmen">
                <ClipboardCheck className="h-4 w-4 mr-3 shrink-0" />
                <div className="text-left">
                  <div className="text-sm font-semibold">Supervisi Asesmen Guru</div>
                  <div className="text-xs text-teal-100">
                    Draft Rapor: {stats?.draftReports ?? 0} • Terbit: {stats?.publishedReports ?? 0}
                  </div>
                </div>
              </Link>
            </Button>

            <div className="pt-2 flex items-center gap-2 text-xs text-slate-500">
              <CheckCircle2 className="h-4 w-4 text-teal-600 shrink-0" />
              <span>Terhubung ke Supabase eksternal / Connected to external Supabase</span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
