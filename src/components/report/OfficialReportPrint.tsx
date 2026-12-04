import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, MessageSquareHeart, Printer, Save } from "lucide-react";
import {
  Cell,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
} from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useParentChildren } from "@/hooks/useParentChildren";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import LogoMark from "@/components/LogoMark";
import { StudentAvatar } from "@/components/shared/StudentAvatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ASSESSMENT_SCALE_META,
  GROOMING_STATUS_META,
  MULTIPLE_INTELLIGENCES_META,
  type AssessmentIndicator,
  type AssessmentScale,
  type GroomingRecord,
  type Guardian,
  type MultipleIntelligencesScores,
  type ReportTerm,
  type Student,
  type StudentAnthropometry,
  type StudentChecklistItem,
  type StudentChecklistSession,
  type StudentPortfolio,
  type StudentReport,
  type StudentReportScore,
} from "@/types/database";

interface OfficialReportPrintProps {
  mode: "parent" | "staff";
  initialStudentId?: string;
}

const ISLAMIC_SUBCATEGORIES = [
  { keys: ["akidah"], label: "Akidah / Faith" },
  { keys: ["hadits", "hadis"], label: "Hadits / Hadith" },
  { keys: ["doa"], label: "Doa Harian / Daily Prayers" },
  { keys: ["adab", "akhlak", "adab_akhlak"], label: "Adab & Akhlak / Manners & Character" },
  { keys: ["fikih", "fikih_ibadah", "fiqih"], label: "Fikih Ibadah / Worship" },
  { keys: ["literasi_arab", "arab"], label: "Literasi Bahasa Arab / Arabic Literacy" },
  { keys: ["literasi_inggris", "inggris", "english"], label: "Literasi Bahasa Inggris / English Literacy" },
  { keys: ["tilawah"], label: "Tilawah / Qur'an Reading" },
  { keys: ["tahfizh", "tahfidz"], label: "Tahfizh / Qur'an Memorization" },
];

const LIFE_SKILL_SUBCATEGORIES = [
  { keys: ["perawatan_diri", "self_care"], label: "Perawatan Diri / Self-Care" },
  { keys: ["berpakaian", "dressing"], label: "Berpakaian / Dressing" },
  { keys: ["makan_minum", "eating", "makan"], label: "Makan & Minum / Eating & Drinking" },
  { keys: ["kemandirian", "independence"], label: "Kemandirian / Independence" },
  { keys: ["kepedulian_lingkungan", "environment"], label: "Kepedulian Lingkungan / Care for Environment" },
];

const HOLISTIC_SUBCATEGORIES = [
  { keys: ["sensorial"], label: "Sensorial / Sensorial" },
  { keys: ["bahasa", "language"], label: "Bahasa / Language" },
  { keys: ["membaca", "reading"], label: "Membaca / Reading" },
  { keys: ["berhitung", "numerasi", "math"], label: "Berhitung / Numeracy" },
  { keys: ["prakarya", "art", "seni"], label: "Prakarya / Arts & Crafts" },
];

const ATTENDANCE_COLORS = ["#0D9488", "#F59E0B", "#3B82F6", "#EF4444"];

function CheckCell({ checked }: { checked: boolean }) {
  return (
    <td className="border border-slate-300 px-2 py-1.5 text-center align-middle w-16">
      {checked ? (
        <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-teal-100 text-teal-800">
          <Check className="h-3.5 w-3.5 stroke-[2.5]" />
        </span>
      ) : (
        <span className="text-slate-300">—</span>
      )}
    </td>
  );
}

export default function OfficialReportPrint({
  mode,
  initialStudentId,
}: OfficialReportPrintProps) {
  const { primaryRole } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const {
    children: parentChildren,
    selectedChildId: parentSelectedId,
    setSelectedChildId: setParentSelectedId,
  } = useParentChildren();

  const [staffStudentId, setStaffStudentId] = useState(initialStudentId || "");
  const [selectedTermId, setSelectedTermId] = useState("");
  const [paperSize, setPaperSize] = useState<"A4" | "F4">("A4");
  const [feedback, setFeedback] = useState("");
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});

  const { data: staffStudents = [] } = useQuery({
    queryKey: ["official-report-staff-students"],
    enabled: mode === "staff",
    queryFn: async () => {
      const { data } = await supabase
        .from("students")
        .select("*")
        .eq("status", "active")
        .order("full_name", { ascending: true });
      return (data ?? []) as Student[];
    },
  });

  useEffect(() => {
    if (mode === "staff" && !staffStudentId && staffStudents.length > 0) {
      setStaffStudentId(staffStudents[0].id);
    }
  }, [mode, staffStudentId, staffStudents]);

  const activeStudentId =
    mode === "staff" ? staffStudentId : parentSelectedId;

  const { data: terms = [] } = useQuery({
    queryKey: ["official-report-terms"],
    queryFn: async () => {
      const { data } = await supabase
        .from("report_terms")
        .select("*, academic_year:academic_years(name)")
        .order("created_at", { ascending: false });
      return (data ?? []) as ReportTerm[];
    },
  });

  useEffect(() => {
    if (!selectedTermId && terms.length > 0) {
      const active = terms.find((t) => t.is_active) ?? terms[0];
      setSelectedTermId(active.id);
    }
  }, [terms, selectedTermId]);

  const { data: bundle, isLoading } = useQuery({
    queryKey: ["official-report-bundle", activeStudentId, selectedTermId],
    enabled: Boolean(activeStudentId && selectedTermId),
    queryFn: async () => {
      const [
        studentRes,
        guardiansRes,
        reportRes,
        anthroRes,
        checklistRes,
        indicatorsRes,
        portfolioRes,
      ] = await Promise.all([
        supabase.from("students").select("*").eq("id", activeStudentId).single(),
        supabase
          .from("student_guardians")
          .select("is_primary, guardian:guardians(*)")
          .eq("student_id", activeStudentId),
        supabase
          .from("student_reports")
          .select("*, class:classes(name, level, homeroom_teacher)")
          .eq("student_id", activeStudentId)
          .eq("report_term_id", selectedTermId)
          .maybeSingle(),
        supabase
          .from("student_anthropometry")
          .select("*")
          .eq("student_id", activeStudentId)
          .order("measured_at", { ascending: true }),
        supabase
          .from("student_checklist_sessions")
          .select("*")
          .eq("student_id", activeStudentId)
          .eq("include_in_report", true)
          .order("session_date", { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from("assessment_indicators")
          .select("*")
          .eq("is_active", true)
          .order("sort_order", { ascending: true }),
        supabase
          .from("student_portfolios")
          .select("*")
          .eq("student_id", activeStudentId)
          .eq("include_in_report", true)
          .order("created_at", { ascending: false }),
      ]);

      const report = reportRes.data as StudentReport | null;
      let reportScores: StudentReportScore[] = [];
      if (report) {
        const { data: sRows } = await supabase
          .from("student_report_scores")
          .select("*")
          .eq("report_id", report.id);
        reportScores = (sRows ?? []) as StudentReportScore[];
      }

      const checklistSession = checklistRes.data as StudentChecklistSession | null;
      let checklistItems: StudentChecklistItem[] = [];
      if (checklistSession) {
        const { data: cRows } = await supabase
          .from("student_checklist_items")
          .select("*")
          .eq("session_id", checklistSession.id);
        checklistItems = (cRows ?? []) as StudentChecklistItem[];
      }

      const guardians = (guardiansRes.data ?? [])
        .map((g) => (g as unknown as { guardian: Guardian | null }).guardian)
        .filter((g): g is Guardian => Boolean(g));

      return {
        student: studentRes.data as Student | null,
        guardians,
        report,
        reportScores,
        anthroList: (anthroRes.data ?? []) as StudentAnthropometry[],
        checklistSession,
        checklistItems,
        indicators: (indicatorsRes.data ?? []) as AssessmentIndicator[],
        portfolios: (portfolioRes.data ?? []) as StudentPortfolio[],
      };
    },
  });

  useEffect(() => {
    setFeedback(bundle?.report?.parent_feedback ?? "");
  }, [bundle?.report?.parent_feedback]);

  useEffect(() => {
    let active = true;
    const loadUrls = async () => {
      const list = bundle?.portfolios ?? [];
      const next: Record<string, string> = {};
      for (const p of list) {
        const { data } = await supabase.storage
          .from("student-portfolios")
          .createSignedUrl(p.storage_path, 3600);
        if (data?.signedUrl) next[p.id] = data.signedUrl;
      }
      if (active) setSignedUrls(next);
    };
    if ((bundle?.portfolios ?? []).length > 0) loadUrls();
    else setSignedUrls({});
    return () => {
      active = false;
    };
  }, [bundle?.portfolios]);

  const saveFeedbackMutation = useMutation({
    mutationFn: async () => {
      if (!bundle?.report?.id) return;
      const now = new Date().toISOString();
      const { error } = await supabase
        .from("student_reports")
        .update({
          parent_feedback: feedback.trim() || null,
          parent_feedback_at: now,
          parent_signed_at: now,
        })
        .eq("id", bundle.report.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["official-report-bundle", activeStudentId, selectedTermId],
      });
      toast({
        title: "Tanggapan Tersimpan / Feedback Saved",
        description: "Tanggapan dan pengesahan orang tua berhasil disimpan.",
      });
    },
    onError: (e: Error) =>
      toast({ title: "Gagal / Failed", description: e.message, variant: "destructive" }),
  });

  const currentTerm = terms.find((t) => t.id === selectedTermId);
  const student = bundle?.student;
  const report = bundle?.report;
  const scoreMap = new Map(
    (bundle?.reportScores ?? []).map((s) => [s.indicator_id, s.score])
  );
  const checklistScoreMap = new Map(
    (bundle?.checklistItems ?? []).map((c) => [c.indicator_id, c])
  );

  const checklistIndicators = (bundle?.indicators ?? []).filter(
    (i) => i.category === "habituation_checklist"
  );
  const islamicIndicators = (bundle?.indicators ?? []).filter(
    (i) => i.category === "islamic"
  );
  const lifeSkillIndicators = (bundle?.indicators ?? []).filter(
    (i) => i.category === "life_skill"
  );
  const holisticIndicators = (bundle?.indicators ?? []).filter(
    (i) => i.category === "holistic"
  );

  const grooming = report?.grooming_status as GroomingRecord | null | undefined;
  const miScores = report?.multiple_intelligences as
    | MultipleIntelligencesScores
    | null
    | undefined;

  const radarData = MULTIPLE_INTELLIGENCES_META.map((m) => ({
    subject: m.id,
    score: miScores?.[m.key] ?? 0,
    fullMark: 5,
  }));

  const dominantStrengths = miScores
    ? [...MULTIPLE_INTELLIGENCES_META]
        .sort((a, b) => (miScores[b.key] ?? 0) - (miScores[a.key] ?? 0))
        .slice(0, 3)
    : [];

  const attendancePieData = report
    ? [
        { name: "Hadir", value: report.attendance_present },
        { name: "Sakit", value: report.attendance_sick },
        { name: "Izin", value: report.attendance_permission },
        { name: "Alpa", value: report.attendance_absent },
      ].filter((d) => d.value > 0)
    : [];

  return (
    <div className="space-y-6">
      {/* Dynamic @page size */}
      <style>{`
        @media print {
          @page {
            size: ${paperSize === "F4" ? "215mm 330mm" : "A4 portrait"};
            margin: 12mm;
          }
        }
      `}</style>

      {/* Top Interactive Action Bar (Hidden on Print) */}
      <Card className="montessori-card print:hidden no-print">
        <CardContent className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:items-center gap-2.5 flex-1">
            {mode === "staff" ? (
              <Select value={staffStudentId} onValueChange={setStaffStudentId}>
                <SelectTrigger className="rounded-xl bg-white lg:w-60">
                  <SelectValue placeholder="Pilih Siswa..." />
                </SelectTrigger>
                <SelectContent>
                  {staffStudents.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.full_name} ({s.nis})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : parentChildren.length > 1 ? (
              <Select value={parentSelectedId} onValueChange={setParentSelectedId}>
                <SelectTrigger className="rounded-xl bg-white lg:w-60">
                  <SelectValue placeholder="Pilih Ananda..." />
                </SelectTrigger>
                <SelectContent>
                  {parentChildren.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.full_name} ({c.nis})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}

            <Select value={selectedTermId} onValueChange={setSelectedTermId}>
              <SelectTrigger className="rounded-xl bg-white lg:w-60">
                <SelectValue placeholder="Pilih Semester..." />
              </SelectTrigger>
              <SelectContent>
                {terms.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name} {t.academic_year?.name ? `— ${t.academic_year.name}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-slate-200 bg-[#FAF8F3] p-0.5">
              {(["A4", "F4"] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setPaperSize(sz)}
                  className={cn(
                    "px-3 py-1.5 rounded-lg text-xs font-bold transition-all",
                    paperSize === sz
                      ? "bg-teal-600 text-white shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  )}
                >
                  {sz}
                </button>
              ))}
            </div>

            <Button
              type="button"
              onClick={() => window.print()}
              disabled={!student}
              className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white"
            >
              <Printer className="h-4 w-4 mr-2" />
              Cetak / Simpan PDF (Print / Save PDF)
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Parent Interactive Feedback Card (Hidden on Print) */}
      {(mode === "parent" || primaryRole === "parent") && report && (
        <Card className="montessori-card print:hidden no-print">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-bold text-slate-800 flex items-center gap-2">
              <MessageSquareHeart className="h-4 w-4 text-teal-700" />
              Tanggapan Orang Tua / Parents&apos; Feedback
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Textarea
              rows={3}
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              placeholder="Tuliskan refleksi, tanggapan, atau doa Ayah/Bunda untuk ananda..."
              className="rounded-xl bg-white"
            />
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-slate-500">
                {report.parent_signed_at
                  ? `Ditandatangani / Signed: ${new Date(
                      report.parent_signed_at
                    ).toLocaleDateString("id-ID")}`
                  : "Belum ditandatangani / Not signed yet"}
              </p>
              <Button
                type="button"
                onClick={() => saveFeedbackMutation.mutate()}
                disabled={saveFeedbackMutation.isPending}
                className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white"
              >
                {saveFeedbackMutation.isPending ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Save className="h-4 w-4 mr-2" />
                )}
                Simpan Tanggapan
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* OFFICIAL PRINTABLE REPORT SHEET */}
      {isLoading ? (
        <Card className="montessori-card p-10 text-center text-sm text-slate-500">
          Memuat Rapor Resmi... / Loading Official Report Card...
        </Card>
      ) : !student ? (
        <Card className="montessori-card p-10 text-center text-sm text-slate-500">
          Pilih siswa untuk menampilkan rapor / Select a student to preview report.
        </Card>
      ) : (
        <div
          className={cn(
            "mx-auto bg-white text-slate-900 border border-teal-900/15 rounded-2xl shadow-sm p-6 sm:p-10 space-y-6 print:border-0 print:shadow-none print:rounded-none print:p-0",
            paperSize === "F4" ? "max-w-[215mm]" : "max-w-[210mm]"
          )}
        >
          {/* KOP RAPOR / OFFICIAL HEADER */}
          <header className="border-b-2 border-teal-700 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="p-1.5 rounded-xl border border-teal-200 bg-teal-50/50">
                <LogoMark className="w-12 h-12" imageClassName="w-12 h-12" />
              </div>
              <div>
                <h1 className="text-lg font-extrabold tracking-tight text-teal-900 uppercase">
                  TK/PAUD TUNAS GENQUPA
                </h1>
                <p className="text-xs font-semibold text-slate-700">
                  Laporan Perkembangan Peserta Didik / Student Progress Report
                </p>
                <p className="text-[11px] text-slate-500">edu-tunas.genqupa.com</p>
              </div>
            </div>
            <div className="text-xs text-slate-700 sm:text-right space-y-0.5">
              <p className="font-bold text-teal-900">
                {currentTerm?.academic_year?.name || "Tahun Ajaran"}
              </p>
              <p className="font-semibold">
                {currentTerm?.name || "Semester"}
                {currentTerm?.name_en ? ` / ${currentTerm.name_en}` : ""}
              </p>
              <p className="text-[11px] text-slate-500">
                Status: {report?.status === "published" ? "Resmi / Published" : "Draf / Draft"}
              </p>
            </div>
          </header>

          {/* BAGIAN I — IDENTITAS, KEHADIRAN & KESEHATAN */}
          <section className="space-y-4 break-inside-avoid">
            <h2 className="text-sm font-bold text-teal-900 bg-teal-50 border-l-4 border-teal-600 px-3 py-1.5 rounded-r-lg">
              Bagian I — Identitas, Kehadiran &amp; Kesehatan / Identity, Attendance &amp; Health
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* A. Data Diri Anak */}
              <div className="border border-slate-200 rounded-xl p-3.5 space-y-2.5">
                <p className="text-xs font-bold text-teal-800 border-b border-slate-100 pb-1">
                  A. Data Diri Anak / Child Profile
                </p>
                <div className="flex items-start gap-3">
                  <StudentAvatar
                    name={student.full_name}
                    photoUrl={student.photo_url}
                    size="lg"
                  />
                  <table className="text-xs w-full">
                    <tbody>
                      <tr>
                        <td className="py-0.5 text-slate-500 w-28">Nama / Name</td>
                        <td className="py-0.5 font-bold text-slate-900">: {student.full_name}</td>
                      </tr>
                      <tr>
                        <td className="py-0.5 text-slate-500">NIS</td>
                        <td className="py-0.5 font-medium">: {student.nis}</td>
                      </tr>
                      <tr>
                        <td className="py-0.5 text-slate-500">TTL / Birth</td>
                        <td className="py-0.5">
                          : {student.birth_place || "—"}, {student.birth_date || "—"}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-0.5 text-slate-500">Kelas / Class</td>
                        <td className="py-0.5 font-medium">: {report?.class?.name || "—"}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* B. Data Keluarga */}
              <div className="border border-slate-200 rounded-xl p-3.5 space-y-2">
                <p className="text-xs font-bold text-teal-800 border-b border-slate-100 pb-1">
                  B. Data Keluarga / Parents &amp; Guardians
                </p>
                {(bundle?.guardians ?? []).length === 0 ? (
                  <p className="text-xs text-slate-400">Belum ada data wali tertaut.</p>
                ) : (
                  <div className="space-y-1.5 text-xs">
                    {(bundle?.guardians ?? []).map((g) => (
                      <div key={g.id} className="flex justify-between border-b border-slate-100 pb-1 last:border-0">
                        <span className="font-semibold text-slate-800">
                          {g.full_name} ({g.relation})
                        </span>
                        <span className="text-slate-500">{g.phone || "—"}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* C. Rekap Kehadiran + Pie Chart & D. Grooming */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="border border-slate-200 rounded-xl p-3.5 space-y-2">
                <p className="text-xs font-bold text-teal-800 border-b border-slate-100 pb-1">
                  C. Rekap Kehadiran / Attendance Summary
                </p>
                <div className="flex items-center gap-3">
                  <table className="text-xs flex-1 border-collapse">
                    <tbody>
                      <tr className="border-b border-slate-100">
                        <td className="py-1">Hadir / Present</td>
                        <td className="py-1 text-right font-bold text-teal-700">
                          {report?.attendance_present ?? 0} hari
                        </td>
                      </tr>
                      <tr className="border-b border-slate-100">
                        <td className="py-1">Sakit / Sick</td>
                        <td className="py-1 text-right font-semibold">
                          {report?.attendance_sick ?? 0} hari
                        </td>
                      </tr>
                      <tr className="border-b border-slate-100">
                        <td className="py-1">Izin / Permission</td>
                        <td className="py-1 text-right font-semibold">
                          {report?.attendance_permission ?? 0} hari
                        </td>
                      </tr>
                      <tr>
                        <td className="py-1">Alpa / Absent</td>
                        <td className="py-1 text-right font-semibold">
                          {report?.attendance_absent ?? 0} hari
                        </td>
                      </tr>
                    </tbody>
                  </table>
                  {attendancePieData.length > 0 && (
                    <div className="w-24 h-24 shrink-0">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={attendancePieData}
                            dataKey="value"
                            cx="50%"
                            cy="50%"
                            innerRadius={18}
                            outerRadius={36}
                            isAnimationActive={false}
                          >
                            {attendancePieData.map((entry, idx) => (
                              <Cell
                                key={entry.name}
                                fill={ATTENDANCE_COLORS[idx % ATTENDANCE_COLORS.length]}
                              />
                            ))}
                          </Pie>
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl p-3.5 space-y-2">
                <p className="text-xs font-bold text-teal-800 border-b border-slate-100 pb-1">
                  D. Kerapihan &amp; Kebersihan Diri / Grooming &amp; Hygiene
                </p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {(
                    [
                      { key: "hair", label: "Rambut / Hair" },
                      { key: "ears", label: "Telinga / Ears" },
                      { key: "nails", label: "Kuku / Nails" },
                      { key: "teeth", label: "Gigi / Teeth" },
                    ] as const
                  ).map((item) => {
                    const st = grooming?.[item.key];
                    const meta = st ? GROOMING_STATUS_META[st] : null;
                    return (
                      <div key={item.key} className="p-2 rounded-lg bg-slate-50 border border-slate-100">
                        <p className="text-[10px] text-slate-500">{item.label}</p>
                        <p className="font-semibold text-slate-800">
                          {meta ? `${meta.id} / ${meta.en}` : "—"}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* E. Antropometri & F. Catatan Kesehatan */}
            <div className="border border-slate-200 rounded-xl p-3.5 space-y-2">
              <p className="text-xs font-bold text-teal-800">
                E. Antropometri &amp; Pertumbuhan / Anthropometry &amp; Growth
              </p>
              <table className="w-full text-xs border-collapse border border-slate-300">
                <thead>
                  <tr className="bg-teal-50 text-teal-900">
                    <th className="border border-slate-300 px-2 py-1.5 text-left">Tanggal / Date</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-center">BB (kg)</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-center">TB (cm)</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-center">LK (cm)</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-left">Keterangan</th>
                  </tr>
                </thead>
                <tbody>
                  {(bundle?.anthroList ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={5} className="border border-slate-300 px-2 py-2 text-center text-slate-400">
                        Belum ada data pengukuran.
                      </td>
                    </tr>
                  ) : (
                    (bundle?.anthroList ?? []).map((a) => (
                      <tr key={a.id}>
                        <td className="border border-slate-300 px-2 py-1">{a.measured_at}</td>
                        <td className="border border-slate-300 px-2 py-1 text-center">{a.weight_kg ?? "—"}</td>
                        <td className="border border-slate-300 px-2 py-1 text-center">{a.height_cm ?? "—"}</td>
                        <td className="border border-slate-300 px-2 py-1 text-center">
                          {a.head_circumference_cm ?? "—"}
                        </td>
                        <td className="border border-slate-300 px-2 py-1">
                          {a.custom_metrics
                            ? Object.entries(a.custom_metrics)
                                .map(([k, v]) => `${k}: ${v}`)
                                .join(", ")
                            : a.notes || "—"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>

              <div className="pt-1 text-xs">
                <span className="font-bold text-teal-800">
                  F. Catatan Kesehatan / Health Notes:{" "}
                </span>
                <span className="text-slate-700">{report?.health_notes || "Sehat / Healthy"}</span>
              </div>
            </div>
          </section>

          {/* BAGIAN II — CEKLIS PEMBIASAAN */}
          <section className="space-y-3 break-before-page break-inside-avoid">
            <h2 className="text-sm font-bold text-teal-900 bg-teal-50 border-l-4 border-teal-600 px-3 py-1.5 rounded-r-lg">
              Bagian II — Ceklis Pembiasaan &amp; Pengembangan / Habituation &amp; Development Checklist
            </h2>

            <table className="w-full text-xs border-collapse border border-slate-300">
              <thead>
                <tr className="bg-teal-50 text-teal-900">
                  <th className="border border-slate-300 px-2 py-1.5 w-10">No</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-left">
                    Indikator / Indicator (ID / EN)
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5 w-12">BB</th>
                  <th className="border border-slate-300 px-2 py-1.5 w-12">MB</th>
                  <th className="border border-slate-300 px-2 py-1.5 w-12">BSH</th>
                  <th className="border border-slate-300 px-2 py-1.5 w-12">BSB</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-left">Catatan</th>
                </tr>
              </thead>
              <tbody>
                {checklistIndicators.map((ind, idx) => {
                  const item = checklistScoreMap.get(ind.id);
                  const sc = item?.score as AssessmentScale | undefined;
                  return (
                    <tr key={ind.id}>
                      <td className="border border-slate-300 px-2 py-1.5 text-center">{idx + 1}</td>
                      <td className="border border-slate-300 px-2 py-1.5">
                        <div className="font-semibold text-slate-900">{ind.title_id}</div>
                        <div className="text-[11px] text-teal-700">{ind.title_en}</div>
                      </td>
                      <CheckCell checked={sc === "BB"} />
                      <CheckCell checked={sc === "MB"} />
                      <CheckCell checked={sc === "BSH"} />
                      <CheckCell checked={sc === "BSB"} />
                      <td className="border border-slate-300 px-2 py-1.5 text-slate-600">
                        {item?.notes || "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 text-xs space-y-1">
              <p className="font-bold text-teal-900">
                Catatan Tindak Lanjut / Follow-up Notes:
              </p>
              <p className="text-slate-700">
                {bundle?.checklistSession?.follow_up_notes ||
                  bundle?.checklistSession?.notes ||
                  "—"}
              </p>
              <p className="text-[10px] text-slate-500 pt-1 border-t border-slate-200">
                Keterangan / Legend:{" "}
                {(["BB", "MB", "BSH", "BSB"] as AssessmentScale[])
                  .map(
                    (k) =>
                      `${k} = ${ASSESSMENT_SCALE_META[k].id} (${ASSESSMENT_SCALE_META[k].en})`
                  )
                  .join(" • ")}
              </p>
            </div>
          </section>

          {/* BAGIAN III — PENCAPAIAN PEMBELAJARAN KEISLAMAN */}
          <section className="space-y-3 break-before-page">
            <h2 className="text-sm font-bold text-teal-900 bg-teal-50 border-l-4 border-teal-600 px-3 py-1.5 rounded-r-lg">
              Bagian III — Pencapaian Pembelajaran Keislaman / Islamic Learning Achievements
            </h2>

            <table className="w-full text-xs border-collapse border border-slate-300">
              <thead>
                <tr className="bg-teal-50 text-teal-900">
                  <th className="border border-slate-300 px-2 py-1.5 text-left">
                    Materi &amp; Indikator / Indicator
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center w-20">
                    Mendengar / Listening
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center w-20">
                    Mengikuti / Imitating
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center w-20">
                    Mencoba / Practicing
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center w-24">
                    Praktik Keseharian / Daily Habit
                  </th>
                </tr>
              </thead>
              <tbody>
                {ISLAMIC_SUBCATEGORIES.map((group) => {
                  const items = islamicIndicators.filter((i) =>
                    group.keys.includes((i.sub_category || "").toLowerCase())
                  );
                  if (items.length === 0) return null;
                  return (
                    <>
                      <tr key={`hdr-${group.label}`} className="bg-slate-100 font-bold text-slate-800">
                        <td colSpan={5} className="border border-slate-300 px-2 py-1">
                          {group.label}
                        </td>
                      </tr>
                      {items.map((ind) => {
                        const sc = scoreMap.get(ind.id);
                        return (
                          <tr key={ind.id}>
                            <td className="border border-slate-300 px-2 py-1.5">
                              <div className="font-medium text-slate-900">{ind.title_id}</div>
                              <div className="text-[11px] text-teal-700">{ind.title_en}</div>
                            </td>
                            <CheckCell checked={sc === "listening"} />
                            <CheckCell checked={sc === "imitating"} />
                            <CheckCell checked={sc === "practicing"} />
                            <CheckCell checked={sc === "daily_habit"} />
                          </tr>
                        );
                      })}
                    </>
                  );
                })}
              </tbody>
            </table>

            {report?.islamic_notes && (
              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs">
                <span className="font-bold text-teal-900">
                  Catatan Guru Keislaman / Teacher&apos;s Islamic Notes:{" "}
                </span>
                <span className="text-slate-700">{report.islamic_notes}</span>
              </div>
            )}
          </section>

          {/* BAGIAN IV — PRAKTIK LIFE SKILL */}
          <section className="space-y-3 break-inside-avoid">
            <h2 className="text-sm font-bold text-teal-900 bg-teal-50 border-l-4 border-teal-600 px-3 py-1.5 rounded-r-lg">
              Bagian IV — Praktik Life Skill / Practical Life Skills
            </h2>

            <table className="w-full text-xs border-collapse border border-slate-300">
              <thead>
                <tr className="bg-teal-50 text-teal-900">
                  <th className="border border-slate-300 px-2 py-1.5 text-left">
                    Keterampilan / Skill (ID / EN)
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center w-24">
                    Perlu Bimbingan / Needs Guidance
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center w-24">
                    Mau Mencoba / Willing to Try
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center w-24">
                    Inisiatif Sendiri / Self-Initiated
                  </th>
                </tr>
              </thead>
              <tbody>
                {LIFE_SKILL_SUBCATEGORIES.map((group) => {
                  const items = lifeSkillIndicators.filter((i) =>
                    group.keys.includes((i.sub_category || "").toLowerCase())
                  );
                  if (items.length === 0) return null;
                  return (
                    <>
                      <tr key={`ls-${group.label}`} className="bg-slate-100 font-bold text-slate-800">
                        <td colSpan={4} className="border border-slate-300 px-2 py-1">
                          {group.label}
                        </td>
                      </tr>
                      {items.map((ind) => {
                        const sc = scoreMap.get(ind.id);
                        return (
                          <tr key={ind.id}>
                            <td className="border border-slate-300 px-2 py-1.5">
                              <div className="font-medium text-slate-900">{ind.title_id}</div>
                              <div className="text-[11px] text-teal-700">{ind.title_en}</div>
                            </td>
                            <CheckCell checked={sc === "needs_guidance"} />
                            <CheckCell checked={sc === "willing_to_try"} />
                            <CheckCell checked={sc === "self_initiated"} />
                          </tr>
                        );
                      })}
                    </>
                  );
                })}
              </tbody>
            </table>
          </section>

          {/* BAGIAN V — PERKEMBANGAN HOLISTIK & KECERDASAN MAJEMUK */}
          <section className="space-y-3 break-before-page break-inside-avoid">
            <h2 className="text-sm font-bold text-teal-900 bg-teal-50 border-l-4 border-teal-600 px-3 py-1.5 rounded-r-lg">
              Bagian V — Perkembangan Holistik &amp; Kecerdasan Majemuk / Holistic &amp; Multiple Intelligences
            </h2>

            <table className="w-full text-xs border-collapse border border-slate-300">
              <thead>
                <tr className="bg-teal-50 text-teal-900">
                  <th className="border border-slate-300 px-2 py-1.5 text-left">
                    Aspek Holistik / Holistic Aspect
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center w-24">
                    Perlu Bimbingan
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center w-24">
                    Mau Mencoba
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center w-24">
                    Inisiatif Sendiri
                  </th>
                </tr>
              </thead>
              <tbody>
                {HOLISTIC_SUBCATEGORIES.map((group) => {
                  const items = holisticIndicators.filter((i) =>
                    group.keys.includes((i.sub_category || "").toLowerCase())
                  );
                  if (items.length === 0) return null;
                  return (
                    <>
                      <tr key={`hol-${group.label}`} className="bg-slate-100 font-bold text-slate-800">
                        <td colSpan={4} className="border border-slate-300 px-2 py-1">
                          {group.label}
                        </td>
                      </tr>
                      {items.map((ind) => {
                        const sc = scoreMap.get(ind.id);
                        return (
                          <tr key={ind.id}>
                            <td className="border border-slate-300 px-2 py-1.5">
                              <div className="font-medium text-slate-900">{ind.title_id}</div>
                              <div className="text-[11px] text-teal-700">{ind.title_en}</div>
                            </td>
                            <CheckCell checked={sc === "needs_guidance"} />
                            <CheckCell checked={sc === "willing_to_try"} />
                            <CheckCell checked={sc === "self_initiated"} />
                          </tr>
                        );
                      })}
                    </>
                  );
                })}
              </tbody>
            </table>

            {miScores && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border border-slate-200 rounded-xl p-4 items-center">
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart cx="50%" cy="50%" outerRadius="70%" data={radarData}>
                      <PolarGrid stroke="#CBD5E1" />
                      <PolarAngleAxis dataKey="subject" tick={{ fontSize: 10, fill: "#334155" }} />
                      <PolarRadiusAxis angle={30} domain={[0, 5]} tick={{ fontSize: 9 }} />
                      <Radar
                        dataKey="score"
                        stroke="#0D9488"
                        fill="#14B8A6"
                        fillOpacity={0.35}
                        isAnimationActive={false}
                      />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-2 text-xs">
                  <p className="font-bold text-teal-900">
                    Potensi Dominan / Dominant Strengths:
                  </p>
                  <ul className="space-y-1">
                    {dominantStrengths.map((d) => (
                      <li
                        key={d.key}
                        className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-teal-50/70 border border-teal-200/70"
                      >
                        <span className="font-semibold text-slate-800">
                          {d.id} / {d.en}
                        </span>
                        <span className="font-bold text-teal-800">
                          {miScores[d.key]} / 5
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </section>

          {/* BAGIAN VI — REFLEKSI & PENGESAHAN */}
          <section className="space-y-4 break-inside-avoid">
            <h2 className="text-sm font-bold text-teal-900 bg-teal-50 border-l-4 border-teal-600 px-3 py-1.5 rounded-r-lg">
              Bagian VI — Refleksi &amp; Pengesahan / Reflection &amp; Official Sign-Off
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/40 space-y-1.5">
                <p className="font-bold text-amber-900">
                  Doa dan Harapan Guru / Teacher&apos;s Prayers &amp; Hopes
                </p>
                <p className="text-slate-700 leading-relaxed">
                  {report?.doa_harapan_id || "—"}
                </p>
                {report?.doa_harapan_en && (
                  <p className="text-slate-500 italic">{report.doa_harapan_en}</p>
                )}
              </div>

              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-1.5">
                <p className="font-bold text-slate-800">
                  Tanggapan Orang Tua / Parents&apos; Feedback
                </p>
                <p className="text-slate-700 leading-relaxed">
                  {report?.parent_feedback || "Belum ada tanggapan / No feedback yet."}
                </p>
                {report?.parent_signed_at && (
                  <p className="text-[10px] text-teal-700 pt-1">
                    Disahkan Orang Tua pada{" "}
                    {new Date(report.parent_signed_at).toLocaleDateString("id-ID")}
                  </p>
                )}
              </div>
            </div>

            {(bundle?.portfolios ?? []).length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-bold text-teal-900">
                  Dokumentasi Portofolio / Portfolio Documentation
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {(bundle?.portfolios ?? []).map((p) => (
                    <div key={p.id} className="border border-slate-200 rounded-xl overflow-hidden">
                      <div className="aspect-video bg-slate-100">
                        {signedUrls[p.id] && (
                          <img
                            src={signedUrls[p.id]}
                            alt={p.title || "Portfolio"}
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>
                      <p className="p-2 text-[11px] font-medium text-slate-700 truncate">
                        {p.title || p.caption_id || "Kegiatan"}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Official Signature Block */}
            <div className="grid grid-cols-3 gap-4 pt-6 text-center text-xs">
              <div className="space-y-14">
                <p className="font-semibold text-slate-700">
                  Mengetahui,
                  <br />
                  Kepala TK/PAUD Tunas GenQuPa
                </p>
                <div className="border-t border-slate-400 mx-4 pt-1 font-bold text-slate-900">
                  ( Kepala Sekolah )
                </div>
              </div>
              <div className="space-y-14">
                <p className="font-semibold text-slate-700">
                  Wali Kelas /
                  <br />
                  Homeroom Teacher
                </p>
                <div className="border-t border-slate-400 mx-4 pt-1 font-bold text-slate-900">
                  {report?.class?.homeroom_teacher || "( Wali Kelas )"}
                </div>
              </div>
              <div className="space-y-14">
                <p className="font-semibold text-slate-700">
                  Orang Tua / Wali /
                  <br />
                  Parent / Guardian
                </p>
                <div className="border-t border-slate-400 mx-4 pt-1 font-bold text-slate-900">
                  {bundle?.guardians?.[0]?.full_name || "( Orang Tua )"}
                </div>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
