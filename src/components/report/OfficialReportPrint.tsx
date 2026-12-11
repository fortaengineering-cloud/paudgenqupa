import { Fragment, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Clock, Loader2, MessageSquareHeart, Printer, Save } from "lucide-react";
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
import { useTeacherScope } from "@/hooks/useTeacherScope";
import { useToast } from "@/hooks/use-toast";
import { cn, formatGenderFull, formatSalawat } from "@/lib/utils";
import {
  DEFAULT_SCHOOL_PROFILE,
  type SchoolProfileForm,
} from "@/pages/admin/AdminSchoolProfilePage";
import LogoMark from "@/components/LogoMark";
import { StudentAvatar } from "@/components/shared/StudentAvatar";
import EditChildBiodataDialog from "@/components/parent/EditChildBiodataDialog";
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

function normalizeSubcategory(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/&/g, " ")
    .replace(/[^a-z0-9\s_-]/g, "")
    .replace(/[\s-]+/g, "_");
}

function groupIndicatorsBySubcategory(
  indicators: AssessmentIndicator[],
  knownGroups: Array<{ keys: string[]; label: string }>
) {
  const grouped = new Map<string, { label: string; items: AssessmentIndicator[] }>();
  for (const indicator of indicators) {
    const label = indicator.sub_category?.trim() || "Umum";
    const key = normalizeSubcategory(label);
    const group = grouped.get(key) ?? { label, items: [] };
    group.items.push(indicator);
    grouped.set(key, group);
  }
  return Array.from(grouped.entries()).map(([key, group]) => ({
    key,
    items: group.items,
    label:
      knownGroups.find((candidate) =>
        candidate.keys.some((knownKey) => normalizeSubcategory(knownKey) === key)
      )?.label ?? group.label,
  }));
}

function CheckCell({ checked, compact = false }: { checked: boolean; compact?: boolean }) {
  return (
    <td
      className={cn(
        "border border-slate-300 py-1.5 text-center align-middle",
        compact ? "px-1 w-8" : "px-2 w-16"
      )}
    >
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
  const { primaryRole, isAdminUser } = useAuth();
  const { isRestrictedTeacher, filterClasses, filterStudents } = useTeacherScope();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const {
    children: parentChildren,
    selectedChildId: parentSelectedId,
    setSelectedChildId: setParentSelectedId,
  } = useParentChildren();

  const [staffStudentId, setStaffStudentId] = useState(initialStudentId || "");
  const [selectedTermId, setSelectedTermId] = useState("");
  const [paperSize, setPaperSize] = useState<"A4" | "F4">("F4");
  const [includeCover, setIncludeCover] = useState(true);
  const [feedback, setFeedback] = useState("");
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [portfoliosLoading, setPortfoliosLoading] = useState(false);
  const [failedImageIds, setFailedImageIds] = useState<Record<string, boolean>>({});
  const [isPreparingPrint, setIsPreparingPrint] = useState(false);
  const [studentPhotoUrl, setStudentPhotoUrl] = useState<string | null>(null);
  const [editBiodataOpen, setEditBiodataOpen] = useState(false);

  const { data: staffStudents = [] } = useQuery({
    queryKey: ["official-report-staff-students", isRestrictedTeacher],
    enabled: mode === "staff",
    queryFn: async () => {
      const [studentsRes, classesRes, enrollmentsRes] = await Promise.all([
        supabase
          .from("students")
          .select("*")
          .eq("status", "active")
          .order("full_name", { ascending: true }),
        supabase.from("classes").select("*").order("name", { ascending: true }),
        supabase.from("enrollments").select("student_id, class_id").eq("status", "active"),
      ]);
      const classes = filterClasses((classesRes.data ?? []) as never[]);
      return filterStudents(
        (studentsRes.data ?? []) as Student[],
        enrollmentsRes.data ?? [],
        classes
      );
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
      setSelectedTermId(terms[0].id);
    }
  }, [terms, selectedTermId]);

  const { data: schoolProfile = DEFAULT_SCHOOL_PROFILE } = useQuery({
    queryKey: ["school-profile"],
    queryFn: async () => {
      const { data, error } = await (supabase as unknown as {
        from: (t: string) => {
          select: (c: string) => {
            limit: (n: number) => {
              maybeSingle: () => Promise<{ data: SchoolProfileForm | null; error: unknown }>;
            };
          };
        };
      })
        .from("school_profile")
        .select("*")
        .limit(1)
        .maybeSingle();
      if (error || !data) return DEFAULT_SCHOOL_PROFILE;
      return {
        ...DEFAULT_SCHOOL_PROFILE,
        ...data,
        email: data.email || DEFAULT_SCHOOL_PROFILE.email,
        website:
          data.website && data.website !== "edu-tunas.genqupa.com"
            ? data.website
            : DEFAULT_SCHOOL_PROFILE.website,
      };
    },
  });

  const { data: bundle, isLoading } = useQuery({
    queryKey: ["official-report-bundle", activeStudentId, selectedTermId],
    enabled: Boolean(activeStudentId && selectedTermId),
    queryFn: async () => {
      const [
        studentRes,
        enrollmentRes,
        guardiansRes,
        reportRes,
        anthroRes,
        checklistRes,
        indicatorsRes,
        portfolioRes,
        principalRes,
        reportDateRes,
      ] = await Promise.all([
        supabase.from("students").select("*").eq("id", activeStudentId).single(),
        supabase
          .from("enrollments")
          .select("class_id, status, classes(name, level, homeroom_teacher)")
          .eq("student_id", activeStudentId)
          .eq("status", "active")
          .maybeSingle(),
        supabase
          .from("student_guardians")
          .select("is_primary, guardian:guardians(*)")
          .eq("student_id", activeStudentId),
        supabase
          .from("student_reports")
          .select("*, class:classes(name, level, homeroom_teacher)")
          .eq("student_id", activeStudentId)
          .eq("term_id", selectedTermId)
          .order("updated_at", { ascending: false })
          .limit(1)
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
          .order("assessment_date", { ascending: false })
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
          .order("activity_date", { ascending: true, nullsFirst: false })
          .order("created_at", { ascending: true }),
        supabase
          .from("site_content")
          .select("content")
          .eq("key", "principal_name")
          .maybeSingle(),
        supabase
          .from("site_content")
          .select("content")
          .eq("key", "report_distribution_date")
          .maybeSingle(),
      ]);

      const report = reportRes.data as unknown as StudentReport | null;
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

      const enrollmentClass = (
        enrollmentRes.data as unknown as {
          classes: { name: string; level: string | null; homeroom_teacher: string | null } | null;
        } | null
      )?.classes ?? null;

      return {
        student: studentRes.data as Student | null,
        enrollmentClass,
        principalName: principalRes.data?.content?.trim() || "",
        reportDateText: reportDateRes.data?.content?.trim() || "",
        guardians,
        report,
        reportScores,
        anthroList: (anthroRes.data ?? []) as StudentAnthropometry[],
        checklistSession,
        checklistItems,
        indicators: (indicatorsRes.data ?? []) as unknown as AssessmentIndicator[],
        portfolios: (portfolioRes.data ?? []) as StudentPortfolio[],
      };
    },
  });

  useEffect(() => {
    let active = true;
    const resolveStudentPhoto = async () => {
      const metaObj = (bundle?.student?.metadata ?? {}) as Record<string, unknown>;
      const metaFoto = typeof metaObj.foto === "string" ? metaObj.foto : "";
      const raw = (bundle?.student?.photo_url || metaFoto || "").trim();
      if (!raw) {
        if (active) setStudentPhotoUrl(null);
        return;
      }
      if (raw.startsWith("data:")) {
        if (active) setStudentPhotoUrl(raw);
        return;
      }

      if (raw.startsWith("http")) {
        const match = raw.match(/\/storage\/v1\/object\/(?:sign|public)\/([^/]+)\/([^?]+)/);
        if (match) {
          const [, bucket, objPath] = match;
          const decodedPath = decodeURIComponent(objPath);
          const { data } = await supabase.storage
            .from(bucket)
            .createSignedUrl(decodedPath, 3600);
          if (data?.signedUrl) {
            if (active) setStudentPhotoUrl(data.signedUrl);
            return;
          }
        }
        if (active) setStudentPhotoUrl(raw);
        return;
      }

      const cleanPath = raw.replace(/^\/+/, "");
      const knownBuckets = ["student-photos", "ppdb-files", "student-portfolios"];
      const matchedPrefix = knownBuckets.find((b) => cleanPath.startsWith(`${b}/`));
      const bucketsToTry = matchedPrefix
        ? [matchedPrefix]
        : knownBuckets;

      for (const bucket of bucketsToTry) {
        const pathInBucket = matchedPrefix
          ? cleanPath.slice(matchedPrefix.length + 1)
          : cleanPath;
        const { data, error } = await supabase.storage
          .from(bucket)
          .createSignedUrl(pathInBucket, 3600);
        if (!error && data?.signedUrl) {
          if (active) setStudentPhotoUrl(data.signedUrl);
          return;
        }
      }

      const pub = supabase.storage.from("student-photos").getPublicUrl(cleanPath);
      if (active) setStudentPhotoUrl(pub.data?.publicUrl ?? null);
    };
    void resolveStudentPhoto();
    return () => {
      active = false;
    };
  }, [bundle?.student?.photo_url, bundle?.student?.metadata]);

  useEffect(() => {
    setFeedback(bundle?.report?.parent_feedback ?? "");
  }, [bundle?.report?.parent_feedback]);

  useEffect(() => {
    let active = true;
    const list = bundle?.portfolios ?? [];
    if (list.length === 0) {
      setSignedUrls({});
      setFailedImageIds({});
      setPortfoliosLoading(false);
      return;
    }

    const loadUrls = async () => {
      setPortfoliosLoading(true);
      setFailedImageIds({});
      try {
        const entries = await Promise.all(
          list.map(async (p) => {
            const rawPath = (p.photo_path ?? "").trim();
            if (!rawPath) return [p.id, ""] as const;
            if (/^(https?:|data:)/i.test(rawPath)) {
              return [p.id, rawPath] as const;
            }
            const cleanPath = rawPath
              .replace(/^\/+/, "")
              .replace(/^student-portfolios\//, "");
            const { data, error } = await supabase.storage
              .from("student-portfolios")
              .createSignedUrl(cleanPath, 3600);
            if (!error && data?.signedUrl) {
              return [p.id, data.signedUrl] as const;
            }
            console.warn("Portfolio signed URL fallback:", cleanPath, error?.message);
            const pub = supabase.storage
              .from("student-portfolios")
              .getPublicUrl(cleanPath);
            return [p.id, pub.data?.publicUrl ?? ""] as const;
          })
        );
        if (active) {
          const next: Record<string, string> = {};
          for (const [id, url] of entries) {
            if (url) next[id] = url;
          }
          setSignedUrls(next);
        }
      } finally {
        if (active) setPortfoliosLoading(false);
      }
    };

    void loadUrls();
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
  const isParentBlockedBeforeDistribution =
    mode === "parent" &&
    !isAdminUser &&
    Boolean(currentTerm) &&
    !currentTerm?.is_published &&
    bundle?.report?.status !== "published";
  const student = bundle?.student;
  const report = bundle?.report;

  const handlePrintPdf = async () => {
    if (!student) return;
    const prevTitle = document.title;
    const meta = (student.metadata ?? {}) as Record<string, unknown>;
    const kelasMeta =
      typeof meta.kelasTujuan === "string" ? meta.kelasTujuan.trim() : "";
    const rawCls =
      report?.class?.name || bundle?.enrollmentClass?.name || kelasMeta || "TK";
    const shortCls = rawCls
      .replace(/\s*Kelas\s*/i, "-")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .trim();

    const rawYear = currentTerm?.academic_year?.name || currentTerm?.title || "";
    const yearMatches = rawYear.match(/\d{4}/g);
    const shortYear =
      yearMatches && yearMatches.length >= 2
        ? `${yearMatches[0].slice(-2)}${yearMatches[1].slice(-2)}`
        : yearMatches && yearMatches.length === 1
        ? yearMatches[0].slice(-2)
        : "";

    document.title = `Lap ${student.full_name} ${shortCls} TunasGenQuPa${shortYear}`.trim();
    setIsPreparingPrint(true);
    try {
      const root = document.querySelector(".report-print-root");
      const imgs = root ? Array.from(root.querySelectorAll("img")) : [];
      const waitImages = Promise.all(
        imgs.map(async (img) => {
          if (!img.complete) {
            await new Promise<void>((resolve) => {
              const done = () => resolve();
              img.addEventListener("load", done, { once: true });
              img.addEventListener("error", done, { once: true });
            });
          }
          await img.decode?.().catch(() => undefined);
        })
      );
      const timeout = new Promise<void>((resolve) => window.setTimeout(resolve, 6000));
      await Promise.race([waitImages, timeout]);
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      );
      window.print();
    } finally {
      setIsPreparingPrint(false);
      setTimeout(() => {
        document.title = prevTitle;
      }, 500);
    }
  };
  const scoreMap = new Map(
    (bundle?.reportScores ?? [])
      .filter((s) => s.indicator_id)
      .map((s) => [s.indicator_id as string, s.score_value])
  );
  const checklistScoreMap = new Map(
    (bundle?.checklistItems ?? [])
      .filter((c) => c.indicator_id)
      .map((c) => [c.indicator_id as string, c])
  );

  const hasSavedIndicatorScore = (indicatorId: string) =>
    scoreMap.has(indicatorId) || checklistScoreMap.has(indicatorId);
  const checklistIndicators = (bundle?.indicators ?? []).filter(
    (i) =>
      i.category === "habituation_checklist" &&
      (i.is_active || hasSavedIndicatorScore(i.id))
  );
  const islamicIndicators = (bundle?.indicators ?? []).filter(
    (i) => i.category === "islamic" && (i.is_active || hasSavedIndicatorScore(i.id))
  );
  const lifeSkillIndicators = (bundle?.indicators ?? []).filter(
    (i) => i.category === "life_skill" && (i.is_active || hasSavedIndicatorScore(i.id))
  );
  const holisticIndicators = (bundle?.indicators ?? []).filter(
    (i) => i.category === "holistic" && (i.is_active || hasSavedIndicatorScore(i.id))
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
    : [];

  const attendancePieData = report
    ? [
        { name: "Hadir", value: report.attendance_present ?? 0 },
        { name: "Sakit", value: report.attendance_sick ?? 0 },
        { name: "Izin", value: report.attendance_excused ?? 0 },
        { name: "Alpa", value: report.attendance_absent ?? 0 },
      ].filter((d) => d.value > 0)
    : [];

  return (
    <div className="space-y-6">
      {/* Dynamic @page size */}
      <style>{`
        @media print {
          @page {
            size: ${paperSize === "F4" ? "215mm 330mm" : "A4 portrait"};
            margin: 12mm 14mm 16mm 17mm;
            @bottom-center {
              content: "Halaman " counter(page) "/" counter(pages);
              font-size: 8.5pt;
              color: #333333;
              vertical-align: top;
              padding-top: 3mm;
            }
          }
          @page :first {
            @bottom-center {
              content: none;
            }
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
                    {t.title} {t.academic_year?.name ? `— ${t.academic_year.name}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {mode === "parent" && student && (
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditBiodataOpen(true)}
                className="rounded-xl border-teal-200 bg-white text-teal-800 hover:bg-teal-50 text-xs"
              >
                Edit Biodata &amp; Foto 4x6
              </Button>
            )}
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

            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeCover}
                onChange={(e) => setIncludeCover(e.target.checked)}
                className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
              <span>
                Sertakan Halaman Sampul / <span className="italic">Include Cover Page</span>
              </span>
            </label>

            <Button
              type="button"
              onClick={() => void handlePrintPdf()}
              disabled={
                !student ||
                isParentBlockedBeforeDistribution ||
                portfoliosLoading ||
                isPreparingPrint
              }
              className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white"
            >
              {portfoliosLoading || isPreparingPrint ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Printer className="h-4 w-4 mr-2" />
              )}
              {portfoliosLoading || isPreparingPrint
                ? "Menyiapkan PDF..."
                : "Cetak / Simpan PDF (Print / Save PDF)"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Parent Interactive Feedback Card (Hidden on Print) */}
      {(mode === "parent" || primaryRole === "parent") &&
        !isParentBlockedBeforeDistribution &&
        report && (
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
      ) : isParentBlockedBeforeDistribution ? (
        <Card className="montessori-card border-amber-200 bg-amber-50/60 p-8 text-center space-y-3">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center">
            <Clock className="h-6 w-6" />
          </div>
          <h2 className="text-base font-bold text-amber-950">
            Rapor Belum Dibagikan / <span className="italic">Report Not Distributed Yet</span>
          </h2>
          <p className="text-xs sm:text-sm text-amber-900/90 max-w-lg mx-auto leading-relaxed">
            Penilaian rapor untuk periode <strong>{currentTerm?.title}</strong> sedang dalam proses pengisian oleh guru dan akan dapat dilihat serta dicetak pada saat waktu <strong>Bagi Rapor</strong> dibuka oleh sekolah.
          </p>
          <div className="pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditBiodataOpen(true)}
              className="rounded-xl border-teal-300 bg-white text-teal-800 hover:bg-teal-50 text-xs"
            >
              Lengkapi / Edit Biodata &amp; Foto 4x6 Ananda
            </Button>
          </div>
        </Card>
      ) : (
        <div
          className={cn(
            "report-print-root report-scale-125 mx-auto bg-white text-slate-900 border border-teal-900/15 rounded-2xl shadow-sm p-6 sm:p-10 space-y-6 print:border-0 print:shadow-none print:rounded-none print:p-0",
            paperSize === "F4" ? "max-w-[215mm]" : "max-w-[210mm]"
          )}
        >
          {/* DEDICATED COVER PAGE (HALAMAN SAMPUL) */}
          {includeCover && (
            <div
              className={cn(
                "flex flex-col justify-between border-2 border-teal-700/80 rounded-2xl p-8 print:p-6 bg-white print:break-after-page print:break-inside-avoid mb-8 print:mb-0 overflow-hidden",
                paperSize === "F4"
                  ? "min-h-[285mm] print:h-[290mm] print:min-h-0"
                  : "min-h-[250mm] print:h-[256mm] print:min-h-0"
              )}
            >
              {/* Top Section */}
              <div className="flex flex-col items-center text-center space-y-4 pt-4">
                <div className="p-3 rounded-2xl border border-teal-200 bg-teal-50/50">
                  <LogoMark className="w-20 h-20" imageClassName="w-20 h-20" />
                </div>
                <div className="space-y-1.5">
                  <h1 className="text-xl sm:text-2xl font-extrabold tracking-wide text-teal-900 uppercase">
                    LAPORAN PERKEMBANGAN PESERTA DIDIK
                  </h1>
                  <p className="text-sm italic font-semibold text-teal-700">
                    Student Progress Report — Fase Fondasi (PAUD)
                  </p>
                  <p className="text-xs font-semibold text-slate-600 pt-1">
                    {currentTerm?.title || "Tahun Ajaran Aktif"}
                  </p>
                </div>
              </div>

              {/* Middle Section (Identitas Peserta Didik) */}
              <div className="mx-auto w-full max-w-md rounded-2xl border-2 border-teal-600/30 bg-teal-50/40 p-6 text-center space-y-3">
                <p className="text-[11px] font-bold uppercase tracking-widest text-teal-800">
                  Identitas Peserta Didik / <span className="italic">Student Identity</span>
                </p>
                <div className="space-y-1">
                  <p className="text-xs text-slate-500">Nama Peserta Didik</p>
                  <p className="text-lg font-extrabold text-slate-900 uppercase tracking-wide">
                    {student.full_name}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-teal-200/70 text-xs">
                  <div>
                    <p className="text-[11px] text-slate-500">NIS</p>
                    <p className="font-mono font-bold text-slate-900">{student.nis || "-"}</p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">Kelas / Rombel</p>
                    <p className="font-bold text-slate-900">
                      {bundle?.enrollmentClass?.name ||
                        (report?.class as { name?: string } | undefined)?.name ||
                        "-"}
                    </p>
                  </div>
                </div>
              </div>

              {/* Bottom Section (Identitas Satuan Pendidikan) */}
              <div className="space-y-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 text-xs text-slate-700 space-y-1.5">
                  <p className="font-bold text-teal-900 uppercase tracking-wide text-[11px] mb-1 text-center">
                    Identitas Satuan Pendidikan /{" "}
                    <span className="italic font-semibold normal-case">School Profile</span>
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-[11px]">
                    <p>
                      <span className="font-semibold text-slate-900">Nama Sekolah:</span>{" "}
                      {schoolProfile.school_name}
                    </p>
                    <p className="sm:pl-16">
                      <span className="font-semibold text-slate-900">NPSN:</span>{" "}
                      {schoolProfile.npsn || "-"}
                    </p>
                    <p className="sm:col-span-2">
                      <span className="font-semibold text-slate-900">Alamat:</span>{" "}
                      {[
                        schoolProfile.address,
                        schoolProfile.village ? `Desa/Kel. ${schoolProfile.village}` : "",
                        schoolProfile.district ? `Kec. ${schoolProfile.district}` : "",
                        schoolProfile.regency,
                        schoolProfile.province,
                        schoolProfile.postal_code,
                      ]
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                    <p>
                      <span className="font-semibold text-slate-900">Email:</span>{" "}
                      {schoolProfile.email || "-"}
                    </p>
                    <p className="sm:pl-16">
                      <span className="font-semibold text-slate-900">Website:</span>{" "}
                      {schoolProfile.website || "-"}
                    </p>
                  </div>
                </div>
                <p className="text-center text-[11px] font-semibold text-teal-800 tracking-wide">
                  {schoolProfile.school_name} • {schoolProfile.regency || "Pandeglang"},{" "}
                  {schoolProfile.province || "Banten"}
                </p>
              </div>
            </div>
          )}

          {/* KOP RAPOR / OFFICIAL HEADER */}
          <header className="border-b-2 border-teal-700 pb-4 flex flex-col sm:flex-row print:flex-row sm:items-center print:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="p-1.5 rounded-xl border border-teal-200 bg-teal-50/50">
                <LogoMark className="w-12 h-12" imageClassName="w-12 h-12" />
              </div>
              <div>
                <h1 className="text-lg font-extrabold tracking-tight text-teal-900 uppercase">
                  TK/PAUD TUNAS GENQUPA
                </h1>
                <p className="text-xs font-semibold text-slate-700">
                  Laporan Perkembangan Peserta Didik / <span className="italic">Student Progress Report</span>
                </p>
                <p className="text-[13.75px] text-slate-500">
                  {schoolProfile.website || "tunas.genqupa.com"}
                </p>
              </div>
            </div>
            <div className="text-xs text-slate-700 sm:text-right space-y-0.5">
              <p className="font-bold text-teal-900">
                {currentTerm?.academic_year?.name || "Tahun Ajaran"}
              </p>
              <p className="font-semibold">
                {currentTerm?.title || "Semester"}
              </p>
              <p className="text-[13.75px] text-slate-500">
                Status: {report?.status === "published" ? "Resmi / Published" : "Draf / Draft"}
              </p>
            </div>
          </header>

          {/* BAGIAN I — IDENTITAS, KEHADIRAN & KESEHATAN */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-teal-50 border-l-4 border-teal-600 px-3 py-1.5 rounded-r-lg">
              <h2 className="text-sm font-bold text-teal-900">
                Bagian I — Biodata Murid, Kehadiran &amp; Kesehatan /{" "}
                <span className="italic font-semibold">Student Biodata, Attendance &amp; Health</span>
              </h2>
              <span className="text-xs font-bold text-teal-800">
                Murid {report?.class?.name || bundle?.enrollmentClass?.name || "TK"} — {student.full_name}
              </span>
            </div>

            {(() => {
              const meta = (student.metadata ?? {}) as Record<string, unknown>;
              const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : "");
              const className =
                report?.class?.name ||
                bundle?.enrollmentClass?.name ||
                str(meta.kelasTujuan) ||
                "TK";
              const fatherGuardian = (bundle?.guardians ?? []).find(
                (g) => g.relation === "father"
              );
              const motherGuardian = (bundle?.guardians ?? []).find(
                (g) => g.relation === "mother"
              );
              const otherGuardian = (bundle?.guardians ?? []).find(
                (g) => g.relation === "other"
              );

              const splitPair = (val?: string | null): [string, string] => {
                if (!val) return ["", ""];
                const parts = val.split(/\s*\/\s*/).map((p) => p.trim()).filter(Boolean);
                if (parts.length >= 2) return [parts[0], parts.slice(1).join(" / ")];
                return [val.trim(), ""];
              };

              // Handle combined "Ayah / Ibu" stored in a single guardian row
              const combinedGuardian =
                (!fatherGuardian && motherGuardian?.full_name.includes("/"))
                  ? motherGuardian
                  : (!motherGuardian && fatherGuardian?.full_name.includes("/"))
                  ? fatherGuardian
                  : (!fatherGuardian && !motherGuardian && otherGuardian?.full_name.includes("/"))
                  ? otherGuardian
                  : null;

              const [splitFatherName, splitMotherName] = combinedGuardian
                ? splitPair(combinedGuardian.full_name)
                : ["", ""];
              const [splitFatherPhone, splitMotherPhone] = combinedGuardian
                ? splitPair(combinedGuardian.phone)
                : ["", ""];
              const [splitFatherJob, splitMotherJob] = combinedGuardian
                ? splitPair(combinedGuardian.occupation)
                : ["", ""];

              const fatherName =
                str(meta.namaAyah) ||
                (!combinedGuardian ? fatherGuardian?.full_name : "") ||
                splitFatherName ||
                "—";
              const fatherJob =
                str(meta.pekerjaanAyah) ||
                (!combinedGuardian ? fatherGuardian?.occupation : "") ||
                splitFatherJob ||
                "—";
              const fatherPhone =
                str(meta.telpAyah) ||
                (!combinedGuardian ? fatherGuardian?.phone : "") ||
                splitFatherPhone ||
                "—";

              const motherName =
                str(meta.namaIbu) ||
                (!combinedGuardian ? motherGuardian?.full_name : "") ||
                splitMotherName ||
                "—";
              const motherJob =
                str(meta.pekerjaanIbu) ||
                (!combinedGuardian ? motherGuardian?.occupation : "") ||
                splitMotherJob ||
                "—";
              const motherPhone =
                str(meta.telpIbu) ||
                (!combinedGuardian ? motherGuardian?.phone : "") ||
                splitMotherPhone ||
                splitFatherPhone ||
                "—";
              const formattedBirthDate = student.birth_date
                ? new Date(student.birth_date).toLocaleDateString("id-ID", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })
                : "—";
              const anakKeNum = meta.anakKe != null && String(meta.anakKe).trim() !== "" ? Number(meta.anakKe) : NaN;
              const saudaraNum =
                meta.jumlahSaudara != null && String(meta.jumlahSaudara).trim() !== ""
                  ? Number(meta.jumlahSaudara)
                  : NaN;
              const totalBersaudara = !Number.isNaN(saudaraNum)
                ? Math.max(saudaraNum + 1, !Number.isNaN(anakKeNum) ? anakKeNum : 1)
                : NaN;
              const childOrderText =
                !Number.isNaN(anakKeNum) && !Number.isNaN(totalBersaudara)
                  ? `Anak ke-${anakKeNum} dari ${totalBersaudara} bersaudara`
                  : !Number.isNaN(anakKeNum)
                  ? `Anak ke-${anakKeNum}`
                  : "—";

              return (
                <>
                  {/* ADIBA-STYLE BIODATA: LARGE 3:4 PHOTO LEFT + DETAILED PROFILE RIGHT */}
                  <div className="grid grid-cols-1 md:grid-cols-12 print:grid-cols-12 gap-4 items-stretch break-inside-avoid">
                    {/* LEFT: LARGE PHOTO CARD */}
                    <div className="md:col-span-4 print:col-span-4 border border-slate-200 rounded-2xl p-3.5 bg-[#FAF8F3]/60 flex flex-col justify-between gap-3">
                      <div className="aspect-[2/3] w-full rounded-xl overflow-hidden border border-slate-200 bg-white flex items-center justify-center shadow-sm">
                        {studentPhotoUrl || str(meta.foto) ? (
                          <img
                            src={studentPhotoUrl || str(meta.foto)}
                            alt={student.full_name}
                            loading="eager"
                            decoding="sync"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="flex flex-col items-center justify-center p-4 text-center">
                            <StudentAvatar name={student.full_name} size="xl" />
                            <p className="text-[12.5px] text-slate-400 mt-2">
                              Pas Foto 4x6
                            </p>
                          </div>
                        )}
                      </div>

                      <div className="space-y-1.5 border-t border-slate-200/80 pt-2.5">
                        <p className="text-sm font-extrabold text-slate-900 uppercase leading-snug">
                          {student.full_name}
                        </p>
                        <div className="flex items-center justify-between text-xs pt-0.5">
                          <span className="text-slate-500">Panggilan</span>
                          <span className="font-semibold text-slate-800">
                            {student.nickname || str(meta.namaPanggilan) || "—"}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-500">Kelas</span>
                          <span className="font-bold text-teal-700">{className}</span>
                        </div>
                      </div>
                    </div>

                    {/* RIGHT: PROFIL & DETAIL MURID */}
                    <div className="md:col-span-8 print:col-span-8 border border-slate-200 rounded-2xl overflow-hidden bg-white">
                      <div className="px-4 py-2.5 bg-teal-50/70 border-b border-slate-200 flex items-center justify-between">
                        <span className="text-xs font-bold text-teal-900 uppercase tracking-wider">
                          A. Profil &amp; Detail Murid / <span className="italic">Student Profile</span>
                        </span>
                      </div>
                      <table className="w-full text-xs">
                        <tbody className="divide-y divide-slate-100">
                          <tr>
                            <td className="px-4 py-2 text-slate-500 font-medium w-44 uppercase text-[13.75px]">
                              Nama / <span className="italic">Name</span>
                            </td>
                            <td className="px-4 py-2 font-semibold text-xs text-slate-900">
                              {student.full_name}
                            </td>
                          </tr>
                          <tr>
                            <td className="px-4 py-2 text-slate-500 font-medium uppercase text-[13.75px]">
                              Jenis Kelamin / <span className="italic">Gender</span>
                            </td>
                            <td className="px-4 py-2 font-semibold text-slate-800">
                              {formatGenderFull(student.gender)}
                            </td>
                          </tr>
                          <tr>
                            <td className="px-4 py-2 text-slate-500 font-medium uppercase text-[13.75px]">
                              Tempat Lahir / <span className="italic">Birth Place</span>
                            </td>
                            <td className="px-4 py-2 font-semibold text-slate-800">
                              {student.birth_place || "—"}
                            </td>
                          </tr>
                          <tr>
                            <td className="px-4 py-2 text-slate-500 font-medium uppercase text-[13.75px] whitespace-nowrap">
                              Tanggal Lahir / <span className="italic">Birth Date</span>
                            </td>
                            <td className="px-4 py-2 font-semibold text-slate-800">
                              {formattedBirthDate}
                            </td>
                          </tr>
                          <tr>
                            <td className="px-4 py-2 text-slate-500 font-medium uppercase text-[13.75px]">
                              NIK Anak
                            </td>
                            <td className="px-4 py-2 font-semibold text-slate-800">
                              {str(meta.nikAnak) || "—"}
                            </td>
                          </tr>
                          <tr>
                            <td className="px-4 py-2 text-slate-500 font-medium uppercase text-[13.75px]">
                              NIS
                            </td>
                            <td className="px-4 py-2 font-semibold text-slate-800">
                              {student.nis}
                            </td>
                          </tr>
                          <tr>
                            <td className="px-4 py-2 text-slate-500 font-medium uppercase text-[13.75px]">
                              Kelas / Rombel
                            </td>
                            <td className="px-4 py-2 font-semibold text-teal-800">
                              {className}
                            </td>
                          </tr>
                          <tr>
                            <td className="px-4 py-2 text-slate-500 font-medium uppercase text-[13.75px]">
                              Status Anak
                            </td>
                            <td className="px-4 py-2 font-semibold text-slate-800">
                              {str(meta.statusAnak) || "Anak Kandung"}
                            </td>
                          </tr>
                          <tr>
                            <td className="px-4 py-2 text-slate-500 font-medium uppercase text-[13.75px]">
                              Anak Ke-
                            </td>
                            <td className="px-4 py-2 font-semibold text-slate-800">
                              {childOrderText}
                            </td>
                          </tr>
                          <tr>
                            <td className="px-4 py-2 text-slate-500 font-medium uppercase text-[13.75px]">
                              Jumlah Saudara Kandung / <span className="italic">Siblings</span>
                            </td>
                            <td className="px-4 py-2 font-semibold text-slate-800">
                              {meta.jumlahSaudara ? `${meta.jumlahSaudara} saudara` : "—"}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* B. ORANG TUA / WALI & DOMISILI */}
                  <div className="border border-slate-200 rounded-2xl p-3.5 space-y-3 bg-white break-inside-avoid">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                      <p className="text-xs font-bold text-teal-800 uppercase tracking-wider">
                        B. Orang Tua / Wali &amp; Domisili / <span className="italic">Parents &amp; Residence</span>
                      </p>
                      <span className="text-[12.5px] text-slate-400 uppercase tracking-wider">
                        Kontak Resmi Keluarga
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-3 text-xs">
                      <div className="p-3 rounded-xl border border-slate-200/80 bg-[#FAF8F3]/60 space-y-1">
                        <p className="text-[12.5px] font-bold uppercase text-teal-700">
                          Ayah Kandung / <span className="italic">Father</span>
                        </p>
                        <p className="text-sm font-bold text-slate-900 uppercase">
                          {fatherName}
                        </p>
                        <p className="text-slate-600">Pekerjaan: {fatherJob}</p>
                        <div className="flex items-center justify-between pt-1 border-t border-slate-200/60">
                          <span className="text-slate-500">Kontak WA</span>
                          <span className="font-semibold text-slate-800">{fatherPhone}</span>
                        </div>
                      </div>

                      <div className="p-3 rounded-xl border border-slate-200/80 bg-[#FAF8F3]/60 space-y-1">
                        <p className="text-[12.5px] font-bold uppercase text-teal-700">
                          Ibu Kandung / <span className="italic">Mother</span>
                        </p>
                        <p className="text-sm font-bold text-slate-900 uppercase">
                          {motherName}
                        </p>
                        <p className="text-slate-600">Pekerjaan: {motherJob}</p>
                        <div className="flex items-center justify-between pt-1 border-t border-slate-200/60">
                          <span className="text-slate-500">Kontak WA</span>
                          <span className="font-semibold text-slate-800">{motherPhone}</span>
                        </div>
                      </div>
                    </div>

                    {otherGuardian && (
                      <div className="p-2.5 rounded-xl border border-slate-200/80 bg-slate-50 text-xs flex justify-between">
                        <span className="font-semibold text-slate-800">
                          Wali: {otherGuardian.full_name}
                        </span>
                        <span className="text-slate-600">{otherGuardian.phone || "—"}</span>
                      </div>
                    )}

                    <div className="p-3 rounded-xl border border-slate-200/80 bg-slate-50/50 text-xs">
                      <p className="text-[12.5px] font-bold uppercase text-slate-500 mb-0.5">
                        Alamat Domisili Lengkap / <span className="italic">Full Address</span>
                      </p>
                      <p className="font-medium text-slate-800">
                        {student.address || str(meta.alamat) || "—"}
                      </p>
                    </div>
                  </div>
                </>
              );
            })()}

            {/* C. Rekap Kehadiran (Kiri) + Pie Chart Berwarna (Kanan) */}
            <div className="grid grid-cols-1 md:grid-cols-2 print:grid-cols-2 gap-4 break-inside-avoid">
              <div className="border border-slate-200 rounded-xl p-3.5 space-y-2">
                <p className="text-xs font-bold text-teal-800 border-b border-slate-100 pb-1">
                  C. Rekap Kehadiran / <span className="italic">Attendance Summary</span>
                </p>
                <table className="text-xs w-full border-collapse">
                  <tbody>
                    <tr className="border-b border-slate-100">
                      <td className="px-3 py-1.5">Hadir / <span className="italic">Present</span></td>
                      <td className="px-3 py-1.5 text-right font-bold text-teal-700">
                        {report?.attendance_present ?? 0} hari
                      </td>
                    </tr>
                    <tr className="border-b border-slate-100">
                      <td className="px-3 py-1.5">Sakit / <span className="italic">Sick</span></td>
                      <td className="px-3 py-1.5 text-right font-semibold">
                        {report?.attendance_sick ?? 0} hari
                      </td>
                    </tr>
                    <tr className="border-b border-slate-100">
                      <td className="px-3 py-1.5">Izin / <span className="italic">Permission</span></td>
                      <td className="px-3 py-1.5 text-right font-semibold">
                        {report?.attendance_excused ?? 0} hari
                      </td>
                    </tr>
                    <tr>
                      <td className="px-3 py-1.5">Alpa / <span className="italic">Absent</span></td>
                      <td className="px-3 py-1.5 text-right font-semibold">
                        {report?.attendance_absent ?? 0} hari
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="border border-slate-200 rounded-xl p-3.5 space-y-2 flex flex-col justify-between">
                <p className="text-xs font-bold text-teal-800 border-b border-slate-100 pb-1">
                  Grafik Kehadiran / <span className="italic">Attendance Chart</span>
                </p>
                <div className="flex items-center justify-center gap-4 flex-1 py-1">
                  <div className="w-32 h-32 shrink-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={
                            attendancePieData.length > 0
                              ? attendancePieData
                              : [{ name: "Kosong", value: 1 }]
                          }
                          dataKey="value"
                          cx="50%"
                          cy="50%"
                          innerRadius={24}
                          outerRadius={50}
                          paddingAngle={attendancePieData.length > 1 ? 3 : 0}
                          isAnimationActive={false}
                        >
                          {attendancePieData.length > 0 ? (
                            attendancePieData.map((entry, idx) => (
                              <Cell
                                key={entry.name}
                                fill={ATTENDANCE_COLORS[idx % ATTENDANCE_COLORS.length]}
                              />
                            ))
                          ) : (
                            <Cell fill="#E2E8F0" />
                          )}
                        </Pie>
                      </PieChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="space-y-1.5 text-[12.5px]">
                    {[
                      { label: "Hadir", color: ATTENDANCE_COLORS[0] },
                      { label: "Sakit", color: ATTENDANCE_COLORS[1] },
                      { label: "Izin", color: ATTENDANCE_COLORS[2] },
                      { label: "Alpa", color: ATTENDANCE_COLORS[3] },
                    ].map((item) => (
                      <div key={item.label} className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="text-slate-700 font-medium">{item.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* D. Kerapihan & Kebersihan Diri (Full Width Memanjang ke Kanan) */}
            <div className="border border-slate-200 rounded-xl p-3.5 space-y-2 break-inside-avoid">
              <p className="text-xs font-bold text-teal-800 border-b border-slate-100 pb-1">
                D. Kerapihan &amp; Kebersihan Diri / <span className="italic">Grooming &amp; Hygiene</span>
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 print:grid-cols-4 gap-2.5 text-xs">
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
                    <div key={item.key} className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                      <p className="text-[12.5px] text-slate-500">{item.label}</p>
                      <p className="font-semibold text-slate-800">
                        {meta ? `${meta.id} / ${meta.en}` : "—"}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* E. Antropometri & F. Catatan Kesehatan */}
            <div className="border border-slate-200 rounded-xl p-3.5 space-y-2 break-inside-avoid">
              <p className="text-xs font-bold text-teal-800">
                E. Antropometri &amp; Pertumbuhan / <span className="italic">Anthropometry &amp; Growth</span>
              </p>
              <div className="w-full touch-scroll-x print:overflow-visible print:block">
              <table className="w-full min-w-[540px] print:min-w-0 text-xs border-collapse border border-slate-300">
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
                          {a.extra_metrics
                            ? Object.entries(a.extra_metrics)
                                .map(([k, v]) => `${k}: ${v}`)
                                .join(", ")
                            : a.notes || "—"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
              </div>

              <div className="pt-1 text-xs">
                <span className="font-bold text-teal-800">
                  F. Catatan Kesehatan / Health Notes:{" "}
                </span>
                <span className="text-slate-700">{report?.health_notes || "Sehat / Healthy"}</span>
              </div>
            </div>
          </section>

          {/* E. GRAFIK TREN PERTUMBUHAN FISIK */}
          {(bundle?.anthroList ?? []).length > 0 && (
            <section className="rounded-xl border border-teal-200 bg-teal-50/20 p-3.5 space-y-2.5 break-inside-avoid">
              <p className="text-xs font-bold text-teal-900">
                G. Grafik Tren Pertumbuhan Fisik /{" "}
                <span className="italic font-semibold text-slate-600">Physical Growth Trend</span>
              </p>
              <div className="grid grid-cols-3 gap-3">
                {[
                  { label: "Berat Badan (BB)", unit: "kg", key: "weight_kg" as const, color: "#0D9488" },
                  { label: "Tinggi Badan (TB)", unit: "cm", key: "height_cm" as const, color: "#2563EB" },
                  { label: "Lingkar Kepala (LK)", unit: "cm", key: "head_circumference_cm" as const, color: "#D97706" },
                ].map((metric) => {
                  const pts = (bundle?.anthroList ?? [])
                    .map((a) => Number(a[metric.key]))
                    .filter((v) => Number.isFinite(v) && v > 0);
                  const latest = pts[pts.length - 1];
                  const first = pts[0];
                  const delta = pts.length > 1 ? +(latest - first).toFixed(1) : null;
                  const minV = pts.length ? Math.min(...pts) - 1 : 0;
                  const maxV = pts.length ? Math.max(...pts) + 1 : 10;
                  const span = Math.max(1, maxV - minV);
                  const svgPts = pts
                    .map((v, i) => {
                      const x = pts.length === 1 ? 60 : 10 + (i / (pts.length - 1)) * 100;
                      const y = 38 - ((v - minV) / span) * 28;
                      return `${x},${y}`;
                    })
                    .join(" ");

                  return (
                    <div
                      key={metric.key}
                      className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] font-semibold text-slate-600">{metric.label}</span>
                        {delta !== null && (
                          <span className="text-[10px] font-bold text-teal-700 bg-teal-50 px-1.5 py-0.5 rounded">
                            {delta >= 0 ? `+${delta}` : delta} {metric.unit}
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-extrabold text-slate-900">
                        {latest != null ? `${latest} ${metric.unit}` : "-"}
                      </p>
                      {pts.length > 1 ? (
                        <svg viewBox="0 0 120 44" className="w-full h-10">
                          <polyline
                            fill="none"
                            stroke={metric.color}
                            strokeWidth="2.2"
                            points={svgPts}
                          />
                          {pts.map((v, i) => {
                            const x = 10 + (i / (pts.length - 1)) * 100;
                            const y = 38 - ((v - minV) / span) * 28;
                            return <circle key={i} cx={x} cy={y} r="3" fill={metric.color} />;
                          })}
                        </svg>
                      ) : (
                        <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden mt-2">
                          <div
                            className="h-full rounded-full"
                            style={{ width: "65%", backgroundColor: metric.color }}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* BAGIAN II — CEKLIS PEMBIASAAN */}
          <section className="space-y-3 break-before-page">
            <h2 className="text-sm font-bold text-teal-900 bg-teal-50 border-l-4 border-teal-600 px-3 py-1.5 rounded-r-lg">
              Bagian II — Ceklis Pembiasaan &amp; Pengembangan /{" "}
              <span className="italic font-semibold">Habituation &amp; Development Checklist</span>
            </h2>

            {/* Grafik Ringkasan Perkembangan Ceklis */}
            {(() => {
              const groups = [
                {
                  label: "Motorik Halus",
                  match: (sub: string) =>
                    sub.toLowerCase().includes("halus") || sub.toLowerCase().includes("fine"),
                },
                {
                  label: "Motorik Kasar",
                  match: (sub: string) =>
                    sub.toLowerCase().includes("kasar") || sub.toLowerCase().includes("gross"),
                },
                {
                  label: "Life Skill & Pembiasaan",
                  match: (sub: string) =>
                    !sub.toLowerCase().includes("halus") &&
                    !sub.toLowerCase().includes("fine") &&
                    !sub.toLowerCase().includes("kasar") &&
                    !sub.toLowerCase().includes("gross"),
                },
              ];
              const items = (bundle?.checklistItems ?? []).filter(
                (it) => it.indicator?.is_active !== false
              );
              if (items.length === 0) return null;

              return (
                <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2 break-inside-avoid">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold text-slate-900">
                      Ringkasan Perkembangan Ceklis /{" "}
                      <span className="italic font-normal text-slate-600">
                        Checklist Summary
                      </span>
                    </p>
                    <div className="flex items-center gap-3 text-[10px] font-semibold">
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" /> BB
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-sm bg-amber-400" /> MB
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-sm bg-teal-500" /> BSH
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-sm bg-emerald-700" /> BSB
                      </span>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    {groups.map((g) => {
                      const gItems = items.filter((it) => {
                        const sub =
                          it.indicator?.sub_category ??
                          checklistIndicators.find((ci) => ci.id === it.indicator_id)
                            ?.sub_category ??
                          "";
                        return g.match(sub);
                      });
                      const total = gItems.length || 1;
                      const counts = {
                        BB: gItems.filter((x) => x.score === "BB").length,
                        MB: gItems.filter((x) => x.score === "MB").length,
                        BSH: gItems.filter((x) => x.score === "BSH").length,
                        BSB: gItems.filter((x) => x.score === "BSB").length,
                      };
                      return (
                        <div key={g.label} className="flex items-center gap-3 text-[11px]">
                          <span className="w-40 shrink-0 font-medium text-slate-700">
                            {g.label}
                          </span>
                          <div className="flex-1 h-3.5 rounded-full bg-slate-100 overflow-hidden flex">
                            {counts.BB > 0 && (
                              <div
                                className="bg-rose-500 h-full"
                                style={{ width: `${(counts.BB / total) * 100}%` }}
                              />
                            )}
                            {counts.MB > 0 && (
                              <div
                                className="bg-amber-400 h-full"
                                style={{ width: `${(counts.MB / total) * 100}%` }}
                              />
                            )}
                            {counts.BSH > 0 && (
                              <div
                                className="bg-teal-500 h-full"
                                style={{ width: `${(counts.BSH / total) * 100}%` }}
                              />
                            )}
                            {counts.BSB > 0 && (
                              <div
                                className="bg-emerald-700 h-full"
                                style={{ width: `${(counts.BSB / total) * 100}%` }}
                              />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
            <p className="sm:hidden print:hidden text-[11px] text-teal-700 font-medium">
              ← Geser tabel ke samping untuk melihat seluruh kolom →
            </p>
            <div className="w-full touch-scroll-x print:overflow-visible print:block">
            <table className="w-full min-w-[640px] print:min-w-0 table-fixed text-xs border-collapse border border-slate-300">
              <thead>
                <tr className="bg-teal-50 text-teal-900">
                  <th className="border border-slate-300 px-1.5 py-1.5 w-8">No</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-left w-[42%]">
                    Indikator / <span className="italic">Indicator</span> (ID / EN)
                  </th>
                  <th className="border border-slate-300 px-1 py-1.5 w-10 text-center">BB</th>
                  <th className="border border-slate-300 px-1 py-1.5 w-10 text-center">MB</th>
                  <th className="border border-slate-300 px-1 py-1.5 w-10 text-center">BSH</th>
                  <th className="border border-slate-300 px-1 py-1.5 w-10 text-center">BSB</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-left">Catatan</th>
                </tr>
              </thead>
              <tbody>
                {(() => {
                  const groups: Array<{ subCategory: string; items: typeof checklistIndicators }> = [];
                  for (const ind of checklistIndicators) {
                    const sub = (ind.sub_category || "Lainnya").trim();
                    let g = groups.find((x) => x.subCategory === sub);
                    if (!g) {
                      g = { subCategory: sub, items: [] };
                      groups.push(g);
                    }
                    g.items.push(ind);
                  }
                  let runningIdx = 0;
                  return groups.map((grp, gIdx) => {
                    const letter = String.fromCharCode(65 + gIdx);
                    const headingText = grp.subCategory.toLowerCase().startsWith("kategori")
                      ? grp.subCategory
                      : `Kategori ${grp.subCategory}`;
                    return (
                      <Fragment key={grp.subCategory}>
                        <tr
                          className="bg-teal-50/70"
                          style={{ breakAfter: "avoid", pageBreakAfter: "avoid" }}
                        >
                          <td
                            colSpan={7}
                            className="border border-slate-300 px-3 py-1.5 font-bold text-teal-900"
                          >
                            {letter}. {headingText}
                          </td>
                        </tr>
                        {grp.items.map((ind) => {
                          runningIdx += 1;
                          const item = checklistScoreMap.get(ind.id);
                          const sc = item?.score as AssessmentScale | undefined;
                          return (
                            <tr key={ind.id}>
                              <td className="border border-slate-300 px-1.5 py-1.5 text-center">
                                {runningIdx}
                              </td>
                              <td className="border border-slate-300 px-2 py-1.5">
                                <div className="font-semibold text-slate-900">
                                  {formatSalawat(ind.title_id)}
                                </div>
                                <div className="text-[13.75px] text-teal-700 italic">
                                  {formatSalawat(ind.title_en)}
                                </div>
                              </td>
                              <CheckCell compact checked={sc === "BB"} />
                              <CheckCell compact checked={sc === "MB"} />
                              <CheckCell compact checked={sc === "BSH"} />
                              <CheckCell compact checked={sc === "BSB"} />
                              <td className="border border-slate-300 px-2 py-1.5 text-slate-600 break-words">
                                {item?.note || "—"}
                              </td>
                            </tr>
                          );
                        })}
                      </Fragment>
                    );
                  });
                })()}
              </tbody>
            </table>
            </div>

            <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 text-xs space-y-1 break-inside-avoid">
              <p className="font-bold text-teal-900">
                Catatan Tindak Lanjut / <span className="italic">Follow-up Notes:</span>
              </p>
              <p className="text-slate-700">
                {bundle?.checklistSession?.follow_up_notes || "—"}
              </p>
              <p className="text-[12.5px] text-slate-500 pt-1 border-t border-slate-200">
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

          {/* BAGIAN III — ASPEK KEISLAMAN */}
          <section className="space-y-3 break-before-page">
            <h2 className="text-sm font-bold text-teal-900 bg-teal-50 border-l-4 border-teal-600 px-3 py-1.5 rounded-r-lg">
              Bagian III — Aspek Keislaman /{" "}
              <span className="italic font-semibold">Islamic Aspect</span>
            </h2>
            <div className="w-full touch-scroll-x print:overflow-visible print:block">
            <table className="w-full min-w-[640px] print:min-w-0 text-xs border-collapse border border-slate-300">
              <thead>
                <tr className="bg-teal-50 text-teal-900">
                  <th className="border border-slate-300 px-1.5 py-1.5 w-10 text-center">No</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-left">
                    Materi &amp; Indikator / <span className="italic">Indicator</span>
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center w-20">
                    Mendengar / <span className="italic">Listening</span>
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center w-20">
                    Mengikuti / <span className="italic">Imitating</span>
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center w-20">
                    Mencoba / <span className="italic">Practicing</span>
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center w-24">
                    Praktik Keseharian / <span className="italic">Daily Habit</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {(() => {
                  let rowNo = 0;
                  return groupIndicatorsBySubcategory(islamicIndicators, ISLAMIC_SUBCATEGORIES).map(
                    ({ key, label, items }) => {
                      if (items.length === 0) return null;
                      const displayLabel =
                        label.trim().toLowerCase() === "sirah"
                          ? "Sirah / Prophetic Biography"
                          : label;
                      return (
                        <Fragment key={key}>
                          <tr className="bg-slate-100 font-bold text-slate-800 break-after-avoid">
                            <td colSpan={6} className="border border-slate-300 px-2 py-1">
                              {displayLabel}
                            </td>
                          </tr>
                          {items.map((ind) => {
                            const sc = scoreMap.get(ind.id);
                            rowNo += 1;
                            return (
                              <tr key={ind.id}>
                                <td className="border border-slate-300 px-1.5 py-1.5 text-center font-medium text-slate-700">
                                  {rowNo}
                                </td>
                                <td className="border border-slate-300 px-2 py-1.5">
                                  <div className="font-medium text-slate-900">{formatSalawat(ind.title_id)}</div>
                                  <div className="text-[13.75px] text-teal-700 italic">{formatSalawat(ind.title_en)}</div>
                                </td>
                                <CheckCell checked={sc === "listening"} />
                                <CheckCell checked={sc === "imitating"} />
                                <CheckCell checked={sc === "practicing"} />
                                <CheckCell checked={sc === "daily_habit"} />
                              </tr>
                            );
                          })}
                        </Fragment>
                      );
                    }
                  );
                })()}
              </tbody>
            </table>
            </div>

            <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 text-xs space-y-1.5 break-inside-avoid">
              <div>
                <span className="font-bold text-teal-900">
                  Catatan Guru Aspek Keislaman /{" "}
                  <span className="italic">Teacher&apos;s Islamic Aspect Notes:</span>{" "}
                </span>
                <span className="text-slate-700">{report?.islamic_notes || "—"}</span>
              </div>
              <div className="pt-1.5 border-t border-slate-200 text-slate-700">
                <span className="font-semibold text-slate-900">
                  Keterangan / <span className="italic">Legend:</span>
                </span>{" "}
                Mendengar = Mendengar / Menyimak (<span className="italic">Listening</span>) • Mengikuti = Mengikuti dengan Bimbingan (<span className="italic">Imitating</span>) • Mencoba = Mulai Mencoba Mandiri (<span className="italic">Practicing</span>) • Praktik Keseharian = Terbiasa dalam Keseharian (<span className="italic">Daily Habit</span>)
              </div>
            </div>
          </section>

          {/* Grafik Capaian Tahsin & Tahfizh Al-Qur'an */}
          {(() => {
            const tahsin = (
              report as unknown as {
                tahsin_progress?: {
                  start_level?: string;
                  end_level?: string;
                  target_level?: string;
                  start_page?: number;
                  current_page?: number;
                  target_page?: number;
                  total_pages?: number;
                  notes?: string;
                } | null;
              }
            )?.tahsin_progress;
            const tahfizh = (
              report as unknown as {
                tahfizh_progress?: {
                  start_surah_count?: number;
                  target_surahs?: number;
                  memorized_surahs?: string[];
                } | null;
              }
            )?.tahfizh_progress;
            if (!tahsin && !tahfizh) return null;

            const tStart = tahsin?.start_page ?? 1;
            const tEnd = tahsin?.current_page ?? 1;
            const tTarget = tahsin?.target_page ?? tahsin?.total_pages ?? 40;
            const tPct = tTarget > 0 ? Math.min(100, Math.round((tEnd / tTarget) * 100)) : 0;
            const tMax = Math.max(tStart, tEnd, tTarget, 1);
            const tY = (v: number) => 118 - (v / tMax) * 92;

            const fStart = tahfizh?.start_surah_count ?? 0;
            const memorized = tahfizh?.memorized_surahs ?? [];
            const fEnd = memorized.length;
            const fTarget = tahfizh?.target_surahs || 27;
            const fPct = fTarget > 0 ? Math.round((fEnd / fTarget) * 100) : 0;
            const fMax = Math.max(fStart, fEnd, fTarget, 1);
            const fY = (v: number) => 118 - (v / fMax) * 92;

            return (
              <div className="grid grid-cols-1 gap-3 break-inside-avoid">
                {/* Left Card: Tahsin / Tilawah */}
                <div className="rounded-xl border border-teal-200 bg-teal-50/30 p-3 space-y-2 flex flex-col justify-between">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-teal-900">Capaian Tahsin / Tilawah</p>
                      <span className="text-[10px] font-bold bg-teal-100 text-teal-800 px-2 py-0.5 rounded-full">
                        {tahsin?.start_level || "Jilid 1"} → {tahsin?.end_level || "Jilid 1"}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5 text-[10px]">
                      <span className="px-2 py-0.5 rounded bg-white border border-teal-200 text-slate-700">
                        Awal: <strong>Hal. {tStart}</strong>
                      </span>
                      <span className="px-2 py-0.5 rounded bg-white border border-teal-200 text-teal-900">
                        Akhir: <strong>Hal. {tEnd}</strong>
                      </span>
                      <span className="px-2 py-0.5 rounded bg-teal-100/70 text-teal-900">
                        Target: <strong>Hal. {tTarget}</strong> ({tPct}%)
                      </span>
                    </div>
                    <svg viewBox="0 0 480 145" className="w-full h-[145px] block bg-white rounded-lg border border-teal-100">
                      <line
                        x1="20"
                        y1={tY(tTarget)}
                        x2="460"
                        y2={tY(tTarget)}
                        stroke="#0D9488"
                        strokeWidth="1.2"
                        strokeDasharray="5 4"
                        opacity="0.6"
                      />
                      <text x="24" y={Math.max(16, tY(tTarget))} dy="-5" textAnchor="start" className="text-[10px] font-semibold fill-teal-700">
                        Target: Hal. {tTarget}
                      </text>
                      <polygon
                        points={`40,122 40,${tY(tStart)} 440,${tY(tEnd)} 440,122`}
                        fill="#0D9488"
                        opacity="0.12"
                      />
                      <polyline
                        fill="none"
                        stroke="#0D9488"
                        strokeWidth="2.5"
                        points={`40,${tY(tStart)} 440,${tY(tEnd)}`}
                      />
                      <circle cx="40" cy={tY(tStart)} r="4" fill="#0D9488" />
                      <text x="40" y={tY(tStart) - 8} textAnchor="middle" className="text-[11px] font-bold fill-slate-800">
                        {tStart}
                      </text>
                      <circle cx="440" cy={tY(tEnd)} r="4" fill="#0D9488" />
                      <text x="440" y={tY(tEnd) - 8} textAnchor="middle" className="text-[11px] font-bold fill-teal-900">
                        {tEnd}
                      </text>
                      <text x="40" y="137" textAnchor="middle" className="text-[10px] fill-slate-500">Awal</text>
                      <text x="440" y="137" textAnchor="middle" className="text-[10px] fill-slate-500">Akhir</text>
                    </svg>
                  </div>
                  {tahsin?.notes && (
                    <p className="text-[10px] italic text-slate-600">{tahsin.notes}</p>
                  )}
                </div>

                {/* Right Card: Tahfizh Juz 30 */}
                <div className="rounded-xl border border-amber-200 bg-amber-50/30 p-3 space-y-2 flex flex-col justify-between">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-amber-900">Capaian Tahfizh Juz 30</p>
                      <span className="text-[10px] font-bold bg-amber-100 text-amber-900 px-2 py-0.5 rounded-full">
                        {fEnd} / {fTarget} Surat ({fPct}%)
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5 text-[10px]">
                      <span className="px-2 py-0.5 rounded bg-white border border-amber-200 text-slate-700">
                        Awal: <strong>{fStart} Surat</strong>
                      </span>
                      <span className="px-2 py-0.5 rounded bg-white border border-amber-200 text-amber-900">
                        Akhir: <strong>{fEnd} Surat</strong>
                      </span>
                      <span className="px-2 py-0.5 rounded bg-amber-100/70 text-amber-900">
                        Target: <strong>{fTarget} Surat</strong>
                      </span>
                    </div>
                    <svg viewBox="0 0 480 145" className="w-full h-[145px] block bg-white rounded-lg border border-amber-100">
                      <line
                        x1="20"
                        y1={fY(fTarget)}
                        x2="460"
                        y2={fY(fTarget)}
                        stroke="#D97706"
                        strokeWidth="1.2"
                        strokeDasharray="5 4"
                        opacity="0.6"
                      />
                      <text x="24" y={Math.max(16, fY(fTarget))} dy="-5" textAnchor="start" className="text-[10px] font-semibold fill-amber-700">
                        Target: {fTarget} Surat
                      </text>
                      <polygon
                        points={`40,122 40,${fY(fStart)} 440,${fY(fEnd)} 440,122`}
                        fill="#D97706"
                        opacity="0.14"
                      />
                      <polyline
                        fill="none"
                        stroke="#D97706"
                        strokeWidth="2.5"
                        points={`40,${fY(fStart)} 440,${fY(fEnd)}`}
                      />
                      <circle cx="40" cy={fY(fStart)} r="4" fill="#D97706" />
                      <text x="40" y={fY(fStart) - 8} textAnchor="middle" className="text-[11px] font-bold fill-slate-800">
                        {fStart}
                      </text>
                      <circle cx="440" cy={fY(fEnd)} r="4" fill="#D97706" />
                      <text x="440" y={fY(fEnd) - 8} textAnchor="middle" className="text-[11px] font-bold fill-amber-900">
                        {fEnd}
                      </text>
                      <text x="40" y="137" textAnchor="middle" className="text-[10px] fill-slate-500">Awal</text>
                      <text x="440" y="137" textAnchor="middle" className="text-[10px] fill-slate-500">Akhir</text>
                    </svg>
                  </div>
                  {memorized.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {memorized.map((s) => (
                        <span
                          key={s}
                          className="px-1.5 py-0.5 rounded bg-white border border-amber-200 text-[9px] font-medium text-amber-900"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* BAGIAN IV — ASPEK PRAKTIK LIFE SKILL */}
          <section className="space-y-3 break-before-page">
            <h2 className="text-sm font-bold text-teal-900 bg-teal-50 border-l-4 border-teal-600 px-3 py-1.5 rounded-r-lg">
              Bagian IV — Aspek Praktik Life Skill /{" "}
              <span className="italic font-semibold">Practical Life Skills Aspect</span>
            </h2>
            <div className="w-full touch-scroll-x print:overflow-visible print:block">
            <table className="w-full min-w-[600px] print:min-w-0 text-xs border-collapse border border-slate-300">
              <thead>
                <tr className="bg-teal-50 text-teal-900">
                  <th className="border border-slate-300 px-1.5 py-1.5 w-10 text-center">No</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-left">
                    Keterampilan / <span className="italic">Skill</span> (ID / EN)
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center w-24">
                    Perlu Bimbingan / <span className="italic">Needs Guidance</span>
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center w-24">
                    Mau Mencoba / <span className="italic">Willing to Try</span>
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center w-24">
                    Inisiatif Sendiri / <span className="italic">Self-Initiated</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {(() => {
                  let rowNo = 0;
                  return groupIndicatorsBySubcategory(lifeSkillIndicators, LIFE_SKILL_SUBCATEGORIES).map(
                    ({ key, label, items }) => {
                      if (items.length === 0) return null;
                      return (
                        <Fragment key={key}>
                          <tr className="bg-slate-100 font-bold text-slate-800 break-after-avoid">
                            <td colSpan={5} className="border border-slate-300 px-2 py-1">
                              {label}
                            </td>
                          </tr>
                          {items.map((ind) => {
                            const sc = scoreMap.get(ind.id);
                            rowNo += 1;
                            return (
                              <tr key={ind.id}>
                                <td className="border border-slate-300 px-1.5 py-1.5 text-center font-medium text-slate-700">
                                  {rowNo}
                                </td>
                                <td className="border border-slate-300 px-2 py-1.5">
                                  <div className="font-medium text-slate-900">{formatSalawat(ind.title_id)}</div>
                                  <div className="text-[13.75px] text-teal-700 italic">{formatSalawat(ind.title_en)}</div>
                                </td>
                                <CheckCell checked={sc === "needs_guidance"} />
                                <CheckCell checked={sc === "willing_to_try"} />
                                <CheckCell checked={sc === "self_initiated"} />
                              </tr>
                            );
                          })}
                        </Fragment>
                      );
                    }
                  );
                })()}
              </tbody>
            </table>
            </div>

            <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 text-xs space-y-1.5 break-inside-avoid">
              <div>
                <span className="font-bold text-teal-900">
                  Catatan Guru Aspek Praktik Life Skill /{" "}
                  <span className="italic">Teacher&apos;s Practical Life Skills Notes:</span>{" "}
                </span>
                <span className="text-slate-700">
                  {(report as { life_skill_notes?: string | null })?.life_skill_notes || "—"}
                </span>
              </div>
              <div className="pt-1.5 border-t border-slate-200 text-slate-700">
                <span className="font-semibold text-slate-900">
                  Keterangan / <span className="italic">Legend:</span>
                </span>{" "}
                Perlu Bimbingan = Membutuhkan Arahan/Bantuan (<span className="italic">Needs Guidance</span>) • Mau Mencoba = Berani Mencoba dengan Sedikit Bimbingan (<span className="italic">Willing to Try</span>) • Inisiatif Sendiri = Melakukan Secara Mandiri Tanpa Disuruh (<span className="italic">Self-Initiated</span>)
              </div>
            </div>
          </section>

          {/* BAGIAN V — ASPEK PERKEMBANGAN HOLISTIK */}
          <section className="space-y-3 break-before-page">
            <h2 className="text-sm font-bold text-teal-900 bg-teal-50 border-l-4 border-teal-600 px-3 py-1.5 rounded-r-lg">
              Bagian V — Aspek Perkembangan Holistik /{" "}
              <span className="italic font-semibold">Holistic Development Aspect</span>
            </h2>
            <div className="w-full touch-scroll-x print:overflow-visible print:block">
            <table className="w-full min-w-[600px] print:min-w-0 text-xs border-collapse border border-slate-300">
              <thead>
                <tr className="bg-teal-50 text-teal-900">
                  <th className="border border-slate-300 px-1.5 py-1.5 w-10 text-center">No</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-left">
                    Aspek Holistik / <span className="italic">Holistic Aspect</span>
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center w-24">
                    Perlu Bimbingan / <span className="italic">Needs Guidance</span>
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center w-24">
                    Mau Mencoba / <span className="italic">Willing to Try</span>
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center w-24">
                    Inisiatif Sendiri / <span className="italic">Self-Initiated</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {(() => {
                  let rowNo = 0;
                  return groupIndicatorsBySubcategory(holisticIndicators, HOLISTIC_SUBCATEGORIES).map(
                    ({ key, label, items }) => {
                      if (items.length === 0) return null;
                      return (
                        <Fragment key={key}>
                          <tr className="bg-slate-100 font-bold text-slate-800 break-after-avoid">
                            <td colSpan={5} className="border border-slate-300 px-2 py-1">
                              {label}
                            </td>
                          </tr>
                          {items.map((ind) => {
                            const sc = scoreMap.get(ind.id);
                            rowNo += 1;
                            return (
                              <tr key={ind.id}>
                                <td className="border border-slate-300 px-1.5 py-1.5 text-center font-medium text-slate-700">
                                  {rowNo}
                                </td>
                                <td className="border border-slate-300 px-2 py-1.5">
                                  <div className="font-medium text-slate-900">{formatSalawat(ind.title_id)}</div>
                                  <div className="text-[13.75px] text-teal-700 italic">{formatSalawat(ind.title_en)}</div>
                                </td>
                                <CheckCell checked={sc === "needs_guidance"} />
                                <CheckCell checked={sc === "willing_to_try"} />
                                <CheckCell checked={sc === "self_initiated"} />
                              </tr>
                            );
                          })}
                        </Fragment>
                      );
                    }
                  );
                })()}
              </tbody>
            </table>
            </div>

            <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 text-xs space-y-1.5 break-inside-avoid">
              <div>
                <span className="font-bold text-teal-900">
                  Catatan Guru Aspek Perkembangan Holistik /{" "}
                  <span className="italic">Teacher&apos;s Holistic Development Notes:</span>{" "}
                </span>
                <span className="text-slate-700">
                  {(report as { holistic_notes?: string | null })?.holistic_notes || "—"}
                </span>
              </div>
              <div className="pt-1.5 border-t border-slate-200 text-slate-700">
                <span className="font-semibold text-slate-900">
                  Keterangan / <span className="italic">Legend:</span>
                </span>{" "}
                Perlu Bimbingan = Membutuhkan Arahan/Bantuan (<span className="italic">Needs Guidance</span>) • Mau Mencoba = Berani Mencoba dengan Sedikit Bimbingan (<span className="italic">Willing to Try</span>) • Inisiatif Sendiri = Melakukan Secara Mandiri Tanpa Disuruh (<span className="italic">Self-Initiated</span>)
              </div>
            </div>

            {miScores && (
              <div className="grid grid-cols-1 md:grid-cols-2 print:grid-cols-2 gap-4 border border-slate-200 rounded-xl p-4 items-center break-inside-avoid">
                <p className="text-xs font-bold text-teal-900 md:col-span-2 print:col-span-2">
                  Profil Kecerdasan Majemuk (1–5) /{" "}
                  <span className="italic font-semibold text-slate-600">
                    Multiple Intelligences Profile
                  </span>
                </p>
                <div className="h-72 w-full max-w-md mx-auto md:col-span-2 print:col-span-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart cx="50%" cy="50%" outerRadius="78%" data={radarData}>
                      <PolarGrid stroke="#CBD5E1" />
                      <PolarAngleAxis dataKey="subject" tick={{ fontSize: 12, fill: "#334155" }} />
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
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 pt-2 border-t border-slate-100 text-[12.5px] leading-relaxed text-slate-700 break-inside-avoid sm:col-span-2">
                  {MULTIPLE_INTELLIGENCES_META.map((m) => (
                    <p key={m.key}>
                      <strong className="text-slate-900">{m.id}:</strong> {m.desc}
                    </p>
                  ))}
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

          {/* BAGIAN VI — NARASI CAPAIAN KURIKULUM MERDEKA */}
          <section className="space-y-4 break-before-page">
            <h2 className="text-sm font-bold text-teal-900 bg-teal-50 border-l-4 border-teal-600 px-3 py-1.5 rounded-r-lg">
              Bagian VI — Narasi Capaian Kurikulum Merdeka /{" "}
              <span className="italic font-semibold">Merdeka Curriculum Narratives</span>
            </h2>

            {/* A. Keterangan Nilai Kualitatif */}
            <div className="rounded-xl border border-teal-200 bg-teal-50/40 p-3.5 space-y-2 text-[12.1px] leading-relaxed break-inside-avoid">
              <p className="font-bold text-teal-950">
                A. Keterangan Nilai Kualitatif /{" "}
                <span className="italic font-semibold">Qualitative Assessment Guide</span>
              </p>
              <div className="space-y-1.5 text-slate-700">
                <p>
                  <strong className="text-slate-900">1. Nilai Agama dan Budi Pekerti:</strong>{" "}
                  Anak mengenal dan beriman kepada Allah Subhanahu wa Ta&apos;ala, mulai mempraktikkan ajaran Islam dan
                  adab sehari-hari, menjaga kebersihan, kesehatan, serta keselamatan diri sebagai
                  bentuk syukur, dan menghargai sesama serta merawat alam ciptaan Allah Subhanahu wa Ta&apos;ala.{" "}
                  <span className="italic text-slate-500">
                    (The child recognizes and believes in Allah Subhanahu wa Ta&apos;ala, practices Islamic teachings
                    and daily manners, maintains cleanliness, health, and personal safety as
                    gratitude, and respects others and Allah&apos;s creation.)
                  </span>
                </p>
                <p>
                  <strong className="text-slate-900">2. Jati Diri:</strong> Anak mengenali,
                  mengekspresikan, dan mengelola emosi diri, membangun hubungan sosial yang sehat,
                  memiliki perilaku positif dan kemandirian terhadap diri serta lingkungan, serta
                  menggunakan fungsi gerak (motorik kasar, halus, dan taktil) untuk mengeksplorasi
                  lingkungan sekitar.{" "}
                  <span className="italic text-slate-500">
                    (The child recognizes and manages emotions, builds healthy social
                    relationships, shows positive behavior and independence, and uses gross, fine,
                    and tactile motor skills to explore the environment.)
                  </span>
                </p>
                <p>
                  <strong className="text-slate-900">
                    3. Dasar-dasar Literasi, Matematika, Sains, Teknologi, Rekayasa, dan Prakarya
                    (STEAM):
                  </strong>{" "}
                  Anak memahami dan mengomunikasikan pikiran secara lisan maupun tulisan,
                  menunjukkan minat pramembaca/pramenulis dan konsep pramatematika, berpikir kritis
                  dan kreatif melalui observasi/eksplorasi lingkungan, serta mengeksplorasi dan
                  mengapresiasi karya kreatif/prakarya.{" "}
                  <span className="italic text-slate-500">
                    (The child communicates ideas verbally and in writing, shows pre-reading/writing
                    and pre-math interest, thinks critically and creatively through exploration, and
                    appreciates creative crafts.)
                  </span>
                </p>
              </div>
            </div>

            {/* B. Narasi Capaian */}
            {(() => {
              const km = (
                report as unknown as {
                  km_narratives?: {
                    agama?: string;
                    jati_diri?: string;
                    literasi_steam?: string;
                    projek?: string;
                  } | null;
                }
              )?.km_narratives;
              const items = [
                { title: "1. Nilai Agama & Budi Pekerti", text: km?.agama },
                { title: "2. Jati Diri", text: km?.jati_diri },
                { title: "3. Dasar Literasi & STEAM", text: km?.literasi_steam },
                {
                  title: "4. Kegiatan Kokurikuler / Projek Penguatan Profil Lulusan",
                  text: km?.projek,
                },
              ].filter((x) => Boolean(x.text?.trim()));

              if (items.length === 0) return null;

              return (
                <div className="space-y-2.5">
                  <p className="text-xs font-bold text-slate-900">
                    B. Narasi Capaian Perkembangan /{" "}
                    <span className="italic font-semibold text-slate-600">
                      Developmental Achievement Narratives
                    </span>
                  </p>
                  <div className="space-y-2.5">
                    {items.map((item) => (
                      <div
                        key={item.title}
                        className="rounded-xl border border-slate-200 bg-white p-3 space-y-1 break-inside-avoid"
                      >
                        <p className="text-[11px] font-bold text-teal-900">{item.title}</p>
                        <p className="text-[11px] text-slate-700 whitespace-pre-line leading-relaxed">
                          {item.text}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}
          </section>

          {/* BAGIAN VII — REFLEKSI & PENGESAHAN */}
          <section className="space-y-4 break-before-page">
            <h2 className="text-sm font-bold text-teal-900 bg-teal-50 border-l-4 border-teal-600 px-3 py-1.5 rounded-r-lg">
              Bagian VII — Refleksi &amp; Pengesahan /{" "}
              <span className="italic font-semibold">Reflection &amp; Official Sign-Off</span>
            </h2>

            <div className="space-y-3 text-xs">
              <div className="w-full p-4 rounded-xl border border-amber-200 bg-amber-50/40 space-y-1.5 min-h-[6.4cm] flex flex-col">
                <p className="font-bold text-amber-900">
                  Doa dan Harapan Guru / <span className="italic">Teacher&apos;s Prayers &amp; Hopes</span>
                </p>
                {report?.teacher_prayers ? (
                  <p className="text-slate-700 leading-relaxed whitespace-pre-line">
                    {formatSalawat(report.teacher_prayers)}
                  </p>
                ) : null}
              </div>

              <div className="w-full p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-1.5 min-h-[4cm] flex flex-col justify-between">
                <div className="space-y-1.5">
                  <p className="font-bold text-slate-800">
                    Tanggapan Orang Tua / <span className="italic">Parents&apos; Feedback</span>
                  </p>
                  {report?.parent_feedback ? (
                    <p className="text-slate-700 leading-relaxed whitespace-pre-line">
                      {report.parent_feedback}
                    </p>
                  ) : null}
                </div>
                {report?.parent_signed_at && (
                  <p className="text-[12.5px] text-teal-700 pt-2">
                    Disahkan Orang Tua pada{" "}
                    {new Date(report.parent_signed_at).toLocaleDateString("id-ID")}
                  </p>
                )}
              </div>
            </div>

            {/* Official Signature Block: Left = Kepala Sekolah, Center = Orang Tua, Right = Wali Kelas */}
            {bundle?.reportDateText && (
              <div className="pt-4 text-right text-xs font-medium text-slate-700">
                {bundle.reportDateText.toLowerCase().includes("pandeglang")
                  ? bundle.reportDateText
                  : `${schoolProfile.regency || "Pandeglang"}, ${bundle.reportDateText}`}
              </div>
            )}
            <div className="grid grid-cols-3 gap-4 pt-4 text-center text-xs items-start">
              <div className="flex flex-col">
                <p className="font-semibold text-slate-700 min-h-[3.75rem]">
                  Mengetahui,
                  <br />
                  Kepala TK/PAUD Tunas GenQuPa
                </p>
                <div className="h-24" />
                <div className="border-t border-slate-400 mx-4 pt-1 font-bold text-slate-900">
                  {schoolProfile.principal_name || bundle?.principalName || "( Kepala Sekolah )"}
                </div>
              </div>
              <div className="flex flex-col">
                <p className="font-semibold text-slate-700 min-h-[3.75rem]">
                  Orang Tua / Wali /
                  <br />
                  <span className="italic">Parent / Guardian</span>
                </p>
                <div className="h-24" />
                <div className="border-t border-slate-400 mx-4 pt-1 font-bold text-slate-900">
                  {(() => {
                    const raw = bundle?.guardians?.[0]?.full_name || "( Orang Tua )";
                    const parts = raw.split("/").map((p) => p.trim()).filter(Boolean);
                    if (parts.length <= 1) return raw;
                    return (
                      <>
                        <span>{parts[0]}</span>
                        <span className="block text-[0.8em] font-medium text-slate-700 leading-tight mt-0.5">
                          {parts.slice(1).join(" / ")}
                        </span>
                      </>
                    );
                  })()}
                </div>
              </div>
              <div className="flex flex-col">
                <p className="font-semibold text-slate-700 min-h-[3.75rem]">
                  Wali Kelas /
                  <br />
                  <span className="italic">Homeroom Teacher</span>
                </p>
                <div className="h-24" />
                <div className="border-t border-slate-400 mx-4 pt-1 font-bold text-slate-900">
                  {report?.class?.homeroom_teacher ||
                    bundle?.enrollmentClass?.homeroom_teacher ||
                    "( Wali Kelas )"}
                </div>
              </div>
            </div>
          </section>

          {(bundle?.portfolios ?? []).length > 0 && (
            <section
              className="space-y-4 break-before-page pt-6 border-t-2 border-dashed border-slate-200 print:border-t-0 print:pt-0"
              style={{ pageBreakBefore: "always", breakBefore: "page" }}
            >
              <div className="space-y-1">
                <h2 className="text-sm font-bold text-teal-900 bg-teal-50 border-l-4 border-teal-600 px-3 py-1.5 rounded-r-lg">
                  Lampiran: Dokumentasi Portofolio /{" "}
                  <span className="italic font-semibold">Attachment: Portfolio Documentation</span>
                </h2>
                <p className="text-xs text-[#333333] px-1">
                  {student?.full_name}
                  {report?.class?.name || bundle?.enrollmentClass?.name
                    ? ` • ${report?.class?.name || bundle?.enrollmentClass?.name}`
                    : ""}
                  {(() => {
                    const termObj = terms?.find((t) => t.id === selectedTermId);
                    const ay = termObj?.academic_year as { name?: string } | string | null | undefined;
                    const ayName = typeof ay === "string" ? ay : ay?.name;
                    return (
                      <>
                        {termObj?.semester ? ` • Semester ${termObj.semester}` : ""}
                        {ayName ? ` (${ayName})` : ""}
                      </>
                    );
                  })()}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-4">
                {[...(bundle?.portfolios ?? [])]
                  .sort((a, b) => {
                    const da = a.activity_date || "9999-12-31";
                    const db = b.activity_date || "9999-12-31";
                    if (da !== db) return da.localeCompare(db);
                    return (a.created_at ?? "").localeCompare(b.created_at ?? "");
                  })
                  .map((p) => {
                  const formattedDate = p.activity_date
                    ? new Date(p.activity_date).toLocaleDateString("id-ID", {
                        day: "numeric",
                        month: "long",
                        year: "numeric",
                      })
                    : "";
                  const imgUrl = signedUrls[p.id];
                  const hasFailed = Boolean(failedImageIds[p.id]);
                  return (
                    <div
                      key={p.id}
                      className="border border-slate-200 rounded-xl overflow-hidden bg-white break-inside-avoid"
                      style={{ pageBreakInside: "avoid", breakInside: "avoid" }}
                    >
                      <div className="aspect-[4/3] w-full bg-slate-50 flex items-center justify-center overflow-hidden">
                        {imgUrl && !hasFailed ? (
                          <img
                            src={imgUrl}
                            alt={p.title || "Portfolio"}
                            loading="eager"
                            decoding="sync"
                            onError={() =>
                              setFailedImageIds((prev) => ({ ...prev, [p.id]: true }))
                            }
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <span className="text-xs text-slate-500 px-3 text-center">
                            {portfoliosLoading ? "Memuat foto..." : "Foto tidak dapat dimuat"}
                          </span>
                        )}
                      </div>
                      <div className="p-3 space-y-1">
                        <p className="text-sm font-bold text-black leading-snug">
                          {p.title || "Kegiatan"}
                        </p>
                        {(formattedDate || p.aspect_tag) && (
                          <p className="text-[11px] text-[#333333]">
                            {formattedDate}
                            {formattedDate && p.aspect_tag ? " • " : ""}
                            {p.aspect_tag && (
                              <span className="font-semibold text-[#0F766E]">{p.aspect_tag}</span>
                            )}
                          </p>
                        )}
                        {p.description && (
                          <p className="text-[12.5px] text-[#333333] leading-snug pt-0.5 whitespace-pre-line">
                            {p.description}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      <EditChildBiodataDialog
        open={editBiodataOpen}
        onOpenChange={setEditBiodataOpen}
        student={student ?? null}
        onSaved={() => {
          queryClient.invalidateQueries({
            queryKey: ["official-report-bundle", activeStudentId, selectedTermId],
          });
          queryClient.invalidateQueries({ queryKey: ["parent-linked-children"] });
        }}
      />
    </div>
  );
}
