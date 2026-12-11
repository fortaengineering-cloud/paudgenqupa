import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  Activity,
  BookOpen,
  BookOpenText,
  CalendarCheck,
  Camera,
  ClipboardList,
  Clock,
  Edit2,
  ExternalLink,
  Ruler,
  Scale,
  ShoppingBag,
  Sparkles,
} from "lucide-react";
import {
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useParentChildren } from "@/hooks/useParentChildren";
import { cn, formatGenderFull } from "@/lib/utils";
import { BilingualHeading, ScaleBadge } from "@/components/shared/BilingualHeading";
import { StudentAvatar } from "@/components/shared/StudentAvatar";
import { resolveStudentPhotoUrl } from "@/lib/studentPhoto";
import EditChildBiodataDialog from "@/components/parent/EditChildBiodataDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  GROOMING_STATUS_META,
  MULTIPLE_INTELLIGENCES_META,
  type AssessmentIndicator,
  type GroomingRecord,
  type MultipleIntelligencesScores,
  type StudentAnthropometry,
  type StudentChecklistItem,
  type StudentChecklistSession,
  type StudentPortfolio,
  type StudentReport,
} from "@/types/database";

const ATTENDANCE_COLORS = ["#0D9488", "#F59E0B", "#3B82F6", "#EF4444"];

export default function ParentHomePage() {
  const { user, session, profile } = useAuth();
  const {
    children,
    selectedChild,
    selectedChildId,
    setSelectedChildId,
    isLoading: loadingChildren,
  } = useParentChildren();

  const queryClient = useQueryClient();
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [childPhotoUrl, setChildPhotoUrl] = useState<string | null>(null);
  const [editBiodataOpen, setEditBiodataOpen] = useState(false);

  const { data: ppdbApplicants = [] } = useQuery({
    queryKey: ["parent-ppdb-applicants", user?.id],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      const { data } = await (supabase as unknown as {
        from: (t: string) => {
          select: (c: string) => {
            eq: (k: string, v: string) => {
              order: (col: string, opts: { ascending: boolean }) => Promise<{ data: unknown[] | null }>;
            };
          };
        };
      })
        .from("ppdb_applicants")
        .select("id, full_name, status, payment_proof_url, metadata, created_at")
        .eq("user_id", user!.id)
        .order("created_at", { ascending: false });
      return (data ?? []) as Array<{
        id: string;
        full_name: string;
        status: string;
        payment_proof_url: string | null;
        metadata: Record<string, unknown> | null;
        created_at: string;
      }>;
    },
  });

  const { data: attendanceSummary } = useQuery({
    queryKey: ["parent-child-attendance", selectedChildId],
    enabled: Boolean(selectedChildId),
    queryFn: async () => {
      const [reportRes, dailyRes] = await Promise.all([
        supabase
          .from("student_reports")
          .select("attendance_present, attendance_sick, attendance_excused, attendance_absent")
          .eq("student_id", selectedChildId)
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
        (supabase as unknown as {
          from: (t: string) => {
            select: (c: string) => {
              eq: (
                k: string,
                v: string
              ) => Promise<{ data: Array<{ status?: string | null }> | null }>;
            };
          };
        })
          .from("student_attendance")
          .select("status")
          .eq("student_id", selectedChildId),
      ]);

      if (reportRes.data) {
        return reportRes.data;
      }

      const counts = {
        attendance_present: 0,
        attendance_sick: 0,
        attendance_excused: 0,
        attendance_absent: 0,
      };
      for (const row of dailyRes.data ?? []) {
        const st = String(row.status || "").toLowerCase();
        if (st === "present" || st === "hadir") counts.attendance_present += 1;
        else if (st === "sick" || st === "sakit") counts.attendance_sick += 1;
        else if (st === "permission" || st === "excused" || st === "izin")
          counts.attendance_excused += 1;
        else if (st === "absent" || st === "alpa") counts.attendance_absent += 1;
      }
      return counts;
    },
  });

  const { data: childData, isLoading: loadingData } = useQuery({
    queryKey: ["parent-child-overview", selectedChildId],
    enabled: Boolean(selectedChildId),
    queryFn: async () => {
      const { data: publishedTerms } = await supabase
        .from("report_terms")
        .select("id")
        .eq("is_published", true);

      const publishedTermIds = (publishedTerms ?? []).map((t) => t.id);
      const isReportDistributed = publishedTermIds.length > 0;

      const [anthroRes, reportsRes, sessionsRes, portfoliosRes] = await Promise.all([
        supabase
          .from("student_anthropometry")
          .select("*")
          .eq("student_id", selectedChildId)
          .order("measured_at", { ascending: true }),
        isReportDistributed
          ? supabase
              .from("student_reports")
              .select("*")
              .eq("student_id", selectedChildId)
              .order("updated_at", { ascending: false })
              .limit(1)
          : Promise.resolve({ data: [] as StudentReport[] }),
        supabase
          .from("student_checklist_sessions")
          .select("*")
          .eq("student_id", selectedChildId)
          .order("assessment_date", { ascending: false })
          .order("created_at", { ascending: false })
          .limit(10),
        supabase
          .from("student_portfolios")
          .select("*")
          .eq("student_id", selectedChildId)
          .order("activity_date", { ascending: true, nullsFirst: false })
          .order("created_at", { ascending: true })
          .limit(8),
      ]);

      const sessions = (sessionsRes.data ?? []) as StudentChecklistSession[];
      let latestSession: StudentChecklistSession | null = sessions[0] ?? null;
      let checklistItems: Array<StudentChecklistItem & { indicator?: AssessmentIndicator }> = [];

      if (sessions.length > 0) {
        const sessionIds = sessions.map((s) => s.id);
        const { data: items } = await supabase
          .from("student_checklist_items")
          .select("*, indicator:assessment_indicators(*)")
          .in("session_id", sessionIds);

        const allItems = (items ?? []) as unknown as Array<
          StudentChecklistItem & { indicator?: AssessmentIndicator }
        >;
        const itemsBySession = new Map<string, typeof allItems>();
        for (const item of allItems) {
          const list = itemsBySession.get(item.session_id) ?? [];
          list.push(item);
          itemsBySession.set(item.session_id, list);
        }

        const sessionWithItems =
          sessions.find((s) => (itemsBySession.get(s.id)?.length ?? 0) > 0) ?? sessions[0];
        latestSession = sessionWithItems;
        checklistItems = [...(itemsBySession.get(sessionWithItems.id) ?? [])];
        checklistItems.sort(
          (a, b) =>
            (a.indicator?.sort_order ?? Number.MAX_SAFE_INTEGER) -
            (b.indicator?.sort_order ?? Number.MAX_SAFE_INTEGER)
        );
      }

      return {
        isReportDistributed,
        anthropometry: (anthroRes.data ?? []) as StudentAnthropometry[],
        latestReport: (reportsRes.data?.[0] ?? null) as StudentReport | null,
        latestSession,
        checklistItems,
        portfolios: (portfoliosRes.data ?? []) as StudentPortfolio[],
      };
    },
  });

  useEffect(() => {
    let active = true;
    const resolvePhoto = async () => {
      if (!selectedChild) {
        if (active) setChildPhotoUrl(null);
        return;
      }
      const url = await resolveStudentPhotoUrl(
        selectedChild.photo_url,
        selectedChild.metadata
      );
      if (active) setChildPhotoUrl(url);
    };
    void resolvePhoto();
    return () => {
      active = false;
    };
  }, [selectedChild?.id, selectedChild?.photo_url, selectedChild?.metadata]);

  useEffect(() => {
    let active = true;
    const loadSignedUrls = async () => {
      const list = childData?.portfolios ?? [];
      if (list.length === 0) {
        if (active) setSignedUrls({});
        return;
      }
      const next: Record<string, string> = {};
      for (const p of list) {
        const { data } = await supabase.storage
          .from("student-portfolios")
          .createSignedUrl(p.photo_path, 3600);
        if (data?.signedUrl) next[p.id] = data.signedUrl;
      }
      if (active) setSignedUrls(next);
    };
    loadSignedUrls();
    const buildEcosystemUrl = (baseUrl: string) => {
    const params = new URLSearchParams();
    if (profile?.name) params.set("name", profile.name);
    if (profile?.phone) params.set("phone", profile.phone);
    if (user?.email) params.set("email", user.email);
    if (selectedChild?.full_name) params.set("student_name", selectedChild.full_name);
    if (selectedChild?.nis) params.set("nis", selectedChild.nis);
    params.set("source", "edu-tunas");

    const hashParams = new URLSearchParams();
    if (session?.access_token) hashParams.set("access_token", session.access_token);
    if (session?.refresh_token) hashParams.set("refresh_token", session.refresh_token);
    if (session?.access_token) hashParams.set("token_type", "bearer");

    const hash = hashParams.toString();
    return `${baseUrl}?${params.toString()}${hash ? `#${hash}` : ""}`;
  };

  return () => {
      active = false;
    };
  }, [childData?.portfolios]);

  if (loadingChildren) {
    const buildEcosystemUrl = (baseUrl: string) => {
    const params = new URLSearchParams();
    if (profile?.name) params.set("name", profile.name);
    if (profile?.phone) params.set("phone", profile.phone);
    if (user?.email) params.set("email", user.email);
    if (selectedChild?.full_name) params.set("student_name", selectedChild.full_name);
    if (selectedChild?.nis) params.set("nis", selectedChild.nis);
    params.set("source", "edu-tunas");

    const hashParams = new URLSearchParams();
    if (session?.access_token) hashParams.set("access_token", session.access_token);
    if (session?.refresh_token) hashParams.set("refresh_token", session.refresh_token);
    if (session?.access_token) hashParams.set("token_type", "bearer");

    const hash = hashParams.toString();
    return `${baseUrl}?${params.toString()}${hash ? `#${hash}` : ""}`;
  };

  return (
      <div className="py-16 text-center text-sm text-slate-500">
        Memuat data ananda... / Loading student profile...
      </div>
    );
  }

  if (children.length === 0) {
    const buildEcosystemUrl = (baseUrl: string) => {
    const params = new URLSearchParams();
    if (profile?.name) params.set("name", profile.name);
    if (profile?.phone) params.set("phone", profile.phone);
    if (user?.email) params.set("email", user.email);
    if (selectedChild?.full_name) params.set("student_name", selectedChild.full_name);
    if (selectedChild?.nis) params.set("nis", selectedChild.nis);
    params.set("source", "edu-tunas");

    const hashParams = new URLSearchParams();
    if (session?.access_token) hashParams.set("access_token", session.access_token);
    if (session?.refresh_token) hashParams.set("refresh_token", session.refresh_token);
    if (session?.access_token) hashParams.set("token_type", "bearer");

    const hash = hashParams.toString();
    return `${baseUrl}?${params.toString()}${hash ? `#${hash}` : ""}`;
  };

  return (
      <Card className="montessori-card p-8 text-center space-y-2">
        <p className="font-semibold text-slate-800">
          Belum Ada Data Siswa Tertaut / No Linked Student Found
        </p>
        <p className="text-sm text-slate-500">
          Silakan hubungi Admin TK/PAUD Tunas GenQuPa untuk menautkan akun wali dengan data siswa.
        </p>
      </Card>
    );
  }

  const latestAnthro =
    childData?.anthropometry[childData.anthropometry.length - 1] ?? null;
  const latestReport = childData?.latestReport ?? null;

  const growthChartData = (childData?.anthropometry ?? []).map((a) => ({
    date: a.measured_at,
    height: a.height_cm ?? 0,
    weight: a.weight_kg ?? 0,
  }));

  const activeAttendance = attendanceSummary ?? latestReport;
  const attendancePieData = activeAttendance
    ? [
        { name: "Hadir / Present", value: activeAttendance.attendance_present ?? 0 },
        { name: "Sakit / Sick", value: activeAttendance.attendance_sick ?? 0 },
        { name: "Izin / Permit", value: activeAttendance.attendance_excused ?? 0 },
        { name: "Alpa / Absent", value: activeAttendance.attendance_absent ?? 0 },
      ].filter((d) => d.value > 0)
    : [];

  const grooming = latestReport?.grooming_status as GroomingRecord | null | undefined;
  const miScores = latestReport?.multiple_intelligences as
    | MultipleIntelligencesScores
    | null
    | undefined;

  const radarData = miScores
    ? MULTIPLE_INTELLIGENCES_META.map((m) => ({
        subject: m.id,
        score: miScores[m.key] ?? 0,
        fullMark: 5,
      }))
    : [];

  const buildEcosystemUrl = (baseUrl: string) => {
    const params = new URLSearchParams();
    if (profile?.name) params.set("name", profile.name);
    if (profile?.phone) params.set("phone", profile.phone);
    if (user?.email) params.set("email", user.email);
    if (selectedChild?.full_name) params.set("student_name", selectedChild.full_name);
    if (selectedChild?.nis) params.set("nis", selectedChild.nis);
    params.set("source", "edu-tunas");

    const hashParams = new URLSearchParams();
    if (session?.access_token) hashParams.set("access_token", session.access_token);
    if (session?.refresh_token) hashParams.set("refresh_token", session.refresh_token);
    if (session?.access_token) hashParams.set("token_type", "bearer");

    const hash = hashParams.toString();
    return `${baseUrl}?${params.toString()}${hash ? `#${hash}` : ""}`;
  };

  return (
    <div className="space-y-6">
      {/* Non-breaking PPDB Status Card for prospective students */}
      {ppdbApplicants.length > 0 && (
        <Card className="montessori-card border-teal-200 bg-teal-50/40">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm sm:text-base font-bold text-teal-950">
              Status Pendaftaran PPDB /{" "}
              <span className="italic font-normal text-teal-800">PPDB Registration Status</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {ppdbApplicants.map((app) => {
              const isVerified = app.status === "verified";
              const isLulus = Boolean(app.metadata?.lulus) || app.status === "accepted";
              const hasProof = Boolean(app.payment_proof_url);
              return (
                <div
                  key={app.id}
                  className="rounded-xl border border-teal-200 bg-white p-3.5 text-xs sm:text-sm space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">{app.full_name}</span>
                    <Badge
                      variant="outline"
                      className={
                        isLulus
                          ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                          : isVerified
                          ? "bg-teal-50 text-teal-800 border-teal-200"
                          : "bg-amber-50 text-amber-800 border-amber-200"
                      }
                    >
                      {isLulus
                        ? "Lulus – Menunggu Pembayaran Uang Masuk"
                        : isVerified
                        ? "Terverifikasi – Undangan Placement Test & Interview Orang Tua"
                        : hasProof
                        ? "Menunggu Verifikasi"
                        : "Tagihan Uang Pendaftaran Rp 200.000"}
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-600">
                    {isLulus
                      ? "Selamat! Ananda dinyatakan Lulus. Silakan selesaikan pembayaran Uang Masuk sesuai rincian yang dikirimkan melalui WhatsApp Admin."
                      : isVerified
                      ? "Pembayaran uang pendaftaran telah diverifikasi. Ananda diundang mengikuti Placement Test & Interview Orang Tua."
                      : hasProof
                      ? "Bukti pembayaran uang pendaftaran Rp 200.000 telah dikirim dan sedang menunggu verifikasi Admin."
                      : "Silakan selesaikan pembayaran Uang Pendaftaran sebesar Rp 200.000 dan unggah bukti transfer."}
                  </p>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <BilingualHeading
          idText="Beranda Perkembangan Anak"
          enText="Child Progress Home"
          subtitleId="Pantau tumbuh kembang, pembiasaan, kecerdasan majemuk & portofolio"
          subtitleEn="Monitor growth, habituation, multiple intelligences & portfolio"
        />

        <div className="flex flex-wrap items-center gap-2">
          <Button
            asChild
            variant="outline"
            className="rounded-xl border-teal-300 text-teal-800 hover:bg-teal-50 w-fit"
          >
            <Link to="/orang-tua/kehadiran">
              Ajukan Izin / Sakit
            </Link>
          </Button>
          <Button
            asChild
            variant="outline"
            className="rounded-xl border-amber-300 text-amber-800 hover:bg-amber-50 w-fit"
          >
            <Link to="/orang-tua/kegiatan">
              Kegiatan &amp; Presensi Wali
            </Link>
          </Button>
          <Button
            asChild
            className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white w-fit"
          >
            <Link to="/orang-tua/rapor">
              <BookOpen className="h-4 w-4 mr-2" />
              Lihat Rapor Digital / View Report Card
            </Link>
          </Button>
        </div>
      </div>

      {/* Child Selector */}
      {children.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {children.map((child) => {
            const active = child.id === selectedChildId;
            const buildEcosystemUrl = (baseUrl: string) => {
    const params = new URLSearchParams();
    if (profile?.name) params.set("name", profile.name);
    if (profile?.phone) params.set("phone", profile.phone);
    if (user?.email) params.set("email", user.email);
    if (selectedChild?.full_name) params.set("student_name", selectedChild.full_name);
    if (selectedChild?.nis) params.set("nis", selectedChild.nis);
    params.set("source", "edu-tunas");

    const hashParams = new URLSearchParams();
    if (session?.access_token) hashParams.set("access_token", session.access_token);
    if (session?.refresh_token) hashParams.set("refresh_token", session.refresh_token);
    if (session?.access_token) hashParams.set("token_type", "bearer");

    const hash = hashParams.toString();
    return `${baseUrl}?${params.toString()}${hash ? `#${hash}` : ""}`;
  };

  return (
              <button
                key={child.id}
                type="button"
                onClick={() => setSelectedChildId(child.id)}
                className={cn(
                  "flex items-center gap-2.5 px-3.5 py-2 rounded-2xl border text-left transition-all",
                  active
                    ? "bg-teal-600 text-white border-teal-600 shadow-sm"
                    : "bg-white text-slate-700 border-teal-900/10 hover:border-teal-300"
                )}
              >
                <StudentAvatar
                  name={child.full_name}
                  photoUrl={child.photo_url}
                  metadata={child.metadata}
                  size="sm"
                />
                <div>
                  <p className="text-xs font-bold leading-tight">{child.full_name}</p>
                  <p
                    className={cn(
                      "text-[11px]",
                      active ? "text-teal-100" : "text-slate-500"
                    )}
                  >
                    NIS: {child.nis}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Selected Student Banner + Grooming Badges */}
      {selectedChild && (
        <Card className="montessori-card bg-gradient-to-r from-teal-50/80 via-white to-amber-50/40">
          <CardContent className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <StudentAvatar
                name={selectedChild.full_name}
                photoUrl={childPhotoUrl ?? selectedChild.photo_url}
                metadata={selectedChild.metadata}
                size="lg"
              />
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {selectedChild.full_name}
                </h2>
                <p className="text-xs text-slate-600">
                  NIS: {selectedChild.nis} • {formatGenderFull(selectedChild.gender)}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {grooming && (
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { key: "hair", label: "Rambut" },
                      { key: "ears", label: "Telinga" },
                      { key: "nails", label: "Kuku" },
                      { key: "teeth", label: "Gigi" },
                    ] as const
                  ).map((g) => {
                    const status = grooming[g.key];
                    const meta = GROOMING_STATUS_META[status];
                    if (!meta) return null;
                    const buildEcosystemUrl = (baseUrl: string) => {
    const params = new URLSearchParams();
    if (profile?.name) params.set("name", profile.name);
    if (profile?.phone) params.set("phone", profile.phone);
    if (user?.email) params.set("email", user.email);
    if (selectedChild?.full_name) params.set("student_name", selectedChild.full_name);
    if (selectedChild?.nis) params.set("nis", selectedChild.nis);
    params.set("source", "edu-tunas");

    const hashParams = new URLSearchParams();
    if (session?.access_token) hashParams.set("access_token", session.access_token);
    if (session?.refresh_token) hashParams.set("refresh_token", session.refresh_token);
    if (session?.access_token) hashParams.set("token_type", "bearer");

    const hash = hashParams.toString();
    return `${baseUrl}?${params.toString()}${hash ? `#${hash}` : ""}`;
  };

  return (
                      <Badge
                        key={g.key}
                        variant="outline"
                        className={cn("text-[11px]", meta.badgeClass)}
                      >
                        {g.label}: {meta.id}
                      </Badge>
                    );
                  })}
                </div>
              )}

              <Button
                asChild
                variant="outline"
                size="sm"
                className="rounded-xl border-teal-200 bg-white text-teal-800 hover:bg-teal-50 text-xs"
              >
                <Link to="/orang-tua/biodata?edit=1">
                  <Edit2 className="h-3.5 w-3.5 mr-1.5" />
                  Edit Biodata &amp; Foto 4x6
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Notice when Bagi Rapor is not yet enabled by Admin */}
      {!loadingData && childData && !childData.isReportDistributed && (
        <Card className="montessori-card border-amber-200 bg-amber-50/60">
          <CardContent className="p-4 flex items-start gap-3">
            <Clock className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs sm:text-sm">
              <p className="font-bold text-amber-950">
                Penilaian Sedang Dalam Proses Pengisian Guru /{" "}
                <span className="italic font-semibold">Assessments In Progress</span>
              </p>
              <p className="text-amber-900/90 text-xs leading-relaxed">
                Data Ceklis Asesmen, Penilaian Rapor Semester, dan Portofolio Foto akan tampil secara otomatis pada saat waktu <strong>Bagi Rapor</strong> dibuka oleh sekolah. Saat ini Ayah/Bunda tetap dapat memeriksa dan melengkapi <strong>Biodata &amp; Foto 4x6</strong> Ananda melalui tombol di atas.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Summary Cards: Weight, Height, Attendance Pie */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="montessori-card">
          <CardContent className="p-5 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-500">
                Berat Badan Terakhir / Latest Weight
              </p>
              <p className="text-2xl font-bold text-slate-900 mt-1">
                {latestAnthro?.weight_kg != null ? `${latestAnthro.weight_kg} kg` : "—"}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {latestAnthro?.measured_at || "Belum ada data"}
              </p>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center">
              <Scale className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>

        <Card className="montessori-card">
          <CardContent className="p-5 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-500">
                Tinggi Badan Terakhir / Latest Height
              </p>
              <p className="text-2xl font-bold text-slate-900 mt-1">
                {latestAnthro?.height_cm != null ? `${latestAnthro.height_cm} cm` : "—"}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {latestAnthro?.measured_at || "Belum ada data"}
              </p>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-teal-50 text-teal-700 border border-teal-200 flex items-center justify-center">
              <Ruler className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>

        <Card className="montessori-card">
          <CardHeader className="pb-1 pt-4 px-5">
            <CardTitle className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
              <CalendarCheck className="h-3.5 w-3.5 text-teal-700" />
              <span>
                Rekap Kehadiran / <span className="italic">Attendance Summary</span>
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="px-5 pb-4 pt-1 flex items-center gap-3">
            <table className="text-xs flex-1 border-collapse">
              <tbody>
                <tr className="border-b border-slate-100">
                  <td className="py-1 text-slate-600">
                    <span className="inline-flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-sm shrink-0 bg-[#0D9488]" />
                      <span>
                        Hadir / <span className="italic">Present</span>
                      </span>
                    </span>
                  </td>
                  <td className="py-1 text-right font-bold text-teal-700">
                    {activeAttendance?.attendance_present ?? 0} hari
                  </td>
                </tr>
                <tr className="border-b border-slate-100">
                  <td className="py-1 text-slate-600">
                    <span className="inline-flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-sm shrink-0 bg-[#F59E0B]" />
                      <span>
                        Sakit / <span className="italic">Sick</span>
                      </span>
                    </span>
                  </td>
                  <td className="py-1 text-right font-semibold text-slate-800">
                    {activeAttendance?.attendance_sick ?? 0} hari
                  </td>
                </tr>
                <tr className="border-b border-slate-100">
                  <td className="py-1 text-slate-600">
                    <span className="inline-flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-sm shrink-0 bg-[#3B82F6]" />
                      <span>
                        Izin / <span className="italic">Permission</span>
                      </span>
                    </span>
                  </td>
                  <td className="py-1 text-right font-semibold text-slate-800">
                    {activeAttendance?.attendance_excused ?? 0} hari
                  </td>
                </tr>
                <tr>
                  <td className="py-1 text-slate-600">
                    <span className="inline-flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-sm shrink-0 bg-[#EF4444]" />
                      <span>
                        Alpa / <span className="italic">Absent</span>
                      </span>
                    </span>
                  </td>
                  <td className="py-1 text-right font-semibold text-slate-800">
                    {activeAttendance?.attendance_absent ?? 0} hari
                  </td>
                </tr>
              </tbody>
            </table>

            {attendancePieData.length > 0 && (
              <div className="w-20 h-20 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={attendancePieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={16}
                      outerRadius={32}
                      paddingAngle={3}
                    >
                      {attendancePieData.map((entry, idx) => (
                        <Cell
                          key={entry.name}
                          fill={ATTENDANCE_COLORS[idx % ATTENDANCE_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Growth Line Chart + Multiple Intelligences Radar Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="montessori-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold text-slate-800 flex items-center gap-2">
              <Activity className="h-4 w-4 text-teal-700" />
              Grafik Pertumbuhan / Anthropometry Growth
            </CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            {growthChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={growthChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Line
                    type="monotone"
                    dataKey="height"
                    name="Tinggi (cm)"
                    stroke="#0D9488"
                    strokeWidth={2.5}
                  />
                  <Line
                    type="monotone"
                    dataKey="weight"
                    name="Berat (kg)"
                    stroke="#D97706"
                    strokeWidth={2.5}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-500">
                Belum ada riwayat antropometri / No growth records yet.
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="montessori-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold text-slate-800 flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-teal-700" />
              Kecerdasan Majemuk / Multiple Intelligences
            </CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            {radarData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart cx="50%" cy="50%" outerRadius="70%" data={radarData}>
                  <PolarGrid stroke="#CBD5E1" />
                  <PolarAngleAxis dataKey="subject" tick={{ fontSize: 10, fill: "#334155" }} />
                  <PolarRadiusAxis angle={30} domain={[0, 5]} tick={{ fontSize: 9 }} />
                  <Tooltip />
                  <Radar
                    name="Skor / Score"
                    dataKey="score"
                    stroke="#0D9488"
                    fill="#14B8A6"
                    fillOpacity={0.35}
                  />
                </RadarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-500">
                Belum ada data kecerdasan majemuk / No intelligence profile yet.
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Habituation Progress */}
      <Card className="montessori-card">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-bold text-slate-800 flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-teal-700" />
            Perkembangan Pembiasaan / Habituation Progress
            {childData?.latestSession?.assessment_date && (
              <span className="text-xs font-normal text-slate-500 ml-auto">
                {childData.latestSession.assessment_date}
              </span>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {loadingData ? (
            <p className="text-sm text-slate-500">Memuat...</p>
          ) : (childData?.checklistItems ?? []).length === 0 ? (
            <p className="text-sm text-slate-500 py-4 text-center">
              Belum ada ceklis pembiasaan terbaru / No recent checklist sessions.
            </p>
          ) : (
            <>
              <div className="space-y-2">
                {(childData?.checklistItems ?? []).map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-xl border border-slate-100 bg-[#FAF8F3] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-semibold text-slate-800">
                        {item.indicator?.title_id || "Indikator"}
                      </p>
                      {item.indicator?.title_en && (
                        <p className="text-[11px] text-teal-700">{item.indicator.title_en}</p>
                      )}
                      {item.note && (
                        <p className="text-[11px] text-slate-500 mt-0.5 italic">
                          Catatan: {item.note}
                        </p>
                      )}
                    </div>
                    <ScaleBadge score={item.score} />
                  </div>
                ))}
              </div>

              {childData?.latestSession?.follow_up_notes && (
                <div className="p-3.5 rounded-xl bg-teal-50/60 border border-teal-200/70 space-y-1">
                  <p className="text-xs font-bold text-teal-900">
                    Catatan Tindak Lanjut Guru / Teacher&apos;s Follow-up Notes
                  </p>
                  <p className="text-xs text-slate-700">
                    {childData.latestSession.follow_up_notes}
                  </p>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Portfolio Gallery */}
      <Card className="montessori-card">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-bold text-slate-800 flex items-center gap-2">
            <Camera className="h-4 w-4 text-teal-700" />
            Galeri Portofolio / Portfolio Gallery
          </CardTitle>
        </CardHeader>
        <CardContent>
          {(childData?.portfolios ?? []).length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              Belum ada foto kegiatan / No activity photos yet.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {(childData?.portfolios ?? []).map((p) => (
                <div
                  key={p.id}
                  className="rounded-2xl border border-slate-200 overflow-hidden bg-white"
                >
                  <div className="aspect-video bg-slate-100">
                    {signedUrls[p.id] ? (
                      <img
                        src={signedUrls[p.id]}
                        alt={p.title || "Portfolio"}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">
                        Memuat...
                      </div>
                    )}
                  </div>
                  <div className="p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <Badge
                        variant="outline"
                        className="text-[10px] border-teal-200 bg-teal-50 text-teal-800"
                      >
                        {p.aspect_tag || "Kegiatan"}
                      </Badge>
                      <span className="text-[10px] text-slate-400">
                        {p.activity_date || (p.created_at ?? "").slice(0, 10)}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-slate-800">
                      {p.title || "Dokumentasi"}
                    </p>
                    {p.description && (
                      <p className="text-[11px] text-slate-500 line-clamp-2">
                        {p.description}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Ekosistem GenQuPa: Pernik & Hifz Cycle */}
      <Card className="montessori-card">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-bold text-slate-800">
            Layanan Ekosistem GenQuPa / <span className="italic">GenQuPa Ecosystem</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <a
            href={buildEcosystemUrl("https://pernik.genqupa.com/")}
            target="_blank"
            rel="noreferrer"
            className="group p-4 rounded-2xl border border-teal-200/80 bg-gradient-to-br from-teal-50/70 to-white hover:border-teal-400 transition-all flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-teal-600 text-white flex items-center justify-center shrink-0">
                <ShoppingBag className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 truncate">
                  Pernik GenQuPa
                </p>
                <p className="text-xs text-slate-600 truncate">
                  Perlengkapan &amp; Seragam / <span className="italic">Merchandise</span>
                </p>
                <p className="text-[11px] text-teal-700 truncate mt-0.5">
                  Akun: {profile?.name || "Wali"} ({profile?.phone || user?.email || "—"})
                </p>
              </div>
            </div>
            <ExternalLink className="h-4 w-4 text-slate-400 group-hover:text-teal-700 shrink-0" />
          </a>

          <a
            href={buildEcosystemUrl("https://hifz-cycle.genqupa.com/")}
            target="_blank"
            rel="noreferrer"
            className="group p-4 rounded-2xl border border-amber-200/80 bg-gradient-to-br from-amber-50/70 to-white hover:border-amber-400 transition-all flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                <BookOpenText className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 truncate">
                  Hifz Cycle GenQuPa
                </p>
                <p className="text-xs text-slate-600 truncate">
                  Pendampingan Hafalan / <span className="italic">Qur&apos;an Cycle</span>
                </p>
                <p className="text-[11px] text-amber-800 truncate mt-0.5">
                  Akun: {profile?.name || "Wali"} ({profile?.phone || user?.email || "—"})
                </p>
              </div>
            </div>
            <ExternalLink className="h-4 w-4 text-slate-400 group-hover:text-amber-700 shrink-0" />
          </a>
        </CardContent>
      </Card>

      <EditChildBiodataDialog
        open={editBiodataOpen}
        onOpenChange={setEditBiodataOpen}
        student={selectedChild}
        onSaved={() => {
          queryClient.invalidateQueries({ queryKey: ["parent-linked-children"] });
          queryClient.invalidateQueries({
            queryKey: ["parent-child-overview", selectedChildId],
          });
        }}
      />
    </div>
  );
}
