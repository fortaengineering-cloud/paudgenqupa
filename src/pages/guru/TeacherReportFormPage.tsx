import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { Edit2, Loader2, Plus, Printer, Save, Trash2 } from "lucide-react";
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useTeacherScope } from "@/hooks/useTeacherScope";
import { useTeacherSelection } from "@/hooks/useTeacherSelection";
import { useToast } from "@/hooks/use-toast";
import { clearFormDraft, loadFormDraft, saveFormDraft } from "@/lib/formDraftCache";
import { AutoDraftNoteButton } from "@/components/assessment/AutoDraftNoteButton";
import {
  generatePedagogicalNoteDraft,
  generateTahsinNoteDraft,
} from "@/lib/reportNoteGenerator";
import ManageIndicatorsDialog from "@/components/shared/ManageIndicatorsDialog";
import {
  IndicatorReorderControls,
  SubCategoryReorderControls,
  computeReorderedCategoryIndicators,
  computeReorderedSubCategories,
  persistIndicatorOrder,
} from "@/components/assessment/IndicatorReorderControls";
import {
  IndicatorDeleteDialog,
  deleteIndicatorsByIds,
  type DeleteTarget,
} from "@/components/assessment/IndicatorDeleteDialog";
import { SlidersHorizontal } from "lucide-react";
import {
  generateKurikulumMerdekaNarratives,
  generateTeacherPrayersNarrative,
  type KurikulumMerdekaNarratives,
} from "@/lib/kurikulumMerdekaNarrative";
import { Wand2 } from "lucide-react";
import { cn, formatGenderFull, formatSalawat } from "@/lib/utils";
import { BilingualHeading } from "@/components/shared/BilingualHeading";
import AssessmentIndicatorEditorDialog from "@/components/assessment/AssessmentIndicatorEditorDialog";
import { StudentAvatar } from "@/components/shared/StudentAvatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  GROOMING_STATUS_META,
  ISLAMIC_STAGE_META,
  MASTERY_STAGE_META,
  MULTIPLE_INTELLIGENCES_META,
  type AssessmentIndicator,
  type GroomingRecord,
  type GroomingStatus,
  type IslamicStage,
  type MasteryStage,
  type MultipleIntelligencesScores,
  type ReportStatus,
  type ReportTerm,
  type SchoolClass,
  type Student,
  type StudentAnthropometry,
  type StudentPortfolio,
} from "@/types/database";

const ISLAMIC_STAGES: IslamicStage[] = [
  "listening",
  "imitating",
  "practicing",
  "daily_habit",
];

const MASTERY_STAGES: MasteryStage[] = [
  "needs_guidance",
  "willing_to_try",
  "self_initiated",
];

const GROOMING_OPTIONS: GroomingStatus[] = [
  "well_maintained",
  "fair",
  "needs_attention",
];

const DEFAULT_GROOMING: GroomingRecord = {
  hair: "well_maintained",
  ears: "well_maintained",
  nails: "well_maintained",
  teeth: "well_maintained",
};

const DEFAULT_INTELLIGENCES: MultipleIntelligencesScores = {
  linguistic: 3,
  logical_mathematical: 3,
  visual_spatial: 3,
  kinesthetic: 3,
  musical: 3,
  interpersonal: 3,
  intrapersonal: 3,
  naturalist: 3,
};

function groupBySubCategory(items: AssessmentIndicator[]) {
  const groups = new Map<string, AssessmentIndicator[]>();
  for (const item of items) {
    const key = item.sub_category || "umum";
    const list = groups.get(key) ?? [];
    list.push(item);
    groups.set(key, list);
  }
  return Array.from(groups.entries());
}

export default function TeacherReportFormPage() {
  const { isRestrictedTeacher, filterClasses, filterStudents } = useTeacherScope();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const {
    selectedTermId,
    setSelectedTermId,
    selectedClassId,
    setSelectedClassId,
    selectedStudentId,
    setSelectedStudentId,
  } = useTeacherSelection("all");
  const [publishReport, setPublishReport] = useState(false);

  const [attendance, setAttendance] = useState({
    present: 0,
    sick: 0,
    permission: 0,
    absent: 0,
  });
  const [grooming, setGrooming] = useState<GroomingRecord>(DEFAULT_GROOMING);
  const [healthNotes, setHealthNotes] = useState("");

  const [newAnthro, setNewAnthro] = useState({
    measured_at: new Date().toISOString().slice(0, 10),
    weight_kg: "",
    height_cm: "",
    head_circumference_cm: "",
    custom_label: "",
    custom_value: "",
  });

  const [scores, setScores] = useState<
    Record<string, { score: string; narrative_id: string; narrative_en: string }>
  >({});

const JUZ_30_SURAHS = [
  "An-Nas", "Al-Falaq", "Al-Ikhlas", "Al-Lahab", "An-Nasr", "Al-Kafirun",
  "Al-Kautsar", "Al-Ma'un", "Quraisy", "Al-Fil", "Al-Humazah", "Al-'Asr",
  "At-Takatsur", "Al-Qari'ah", "Al-'Adiyat", "Az-Zalzalah", "Al-Bayyinah",
  "Al-Qadr", "Al-'Alaq", "At-Tin", "Al-Insyirah", "Ad-Dhuha", "Al-Lail",
  "Asy-Syams", "Al-Balad", "Al-Fajr", "Al-Ghasyiyah", "Al-A'la", "At-Tariq",
  "Al-Buruj", "Al-Insyiqaq", "Al-Muthaffifin", "Al-Infithar", "At-Takwir",
  "'Abasa", "An-Nazi'at", "An-Naba'",
];

const TAHSIN_LEVELS = [
  "Jilid PAUD", "Jilid 1", "Jilid 2", "Jilid 3", "Jilid 4", "Jilid 5", "Jilid 6",
  "Pra-Al-Qur'an", "Al-Qur'an",
];

  const [islamicNotes, setIslamicNotes] = useState("");
  const [tahsinProgress, setTahsinProgress] = useState({
    start_level: "Jilid 1",
    end_level: "Jilid 1",
    target_level: "Jilid 1",
    start_page: 1,
    current_page: 1,
    target_page: 40,
    notes: "",
  });
  const [tahfizhProgress, setTahfizhProgress] = useState<{
    start_surah_count: number;
    target_surahs: number;
    memorized_surahs: string[];
  }>({
    start_surah_count: 0,
    target_surahs: 27,
    memorized_surahs: [],
  });
  const [lifeSkillNotes, setLifeSkillNotes] = useState("");
  const [holisticNotes, setHolisticNotes] = useState("");
  const [intelligences, setIntelligences] =
    useState<MultipleIntelligencesScores>(DEFAULT_INTELLIGENCES);

  const [doaHarapanId, setDoaHarapanId] = useState("");
  const [doaHarapanEn, setDoaHarapanEn] = useState("");
  const lastHydratedKeyRef = useRef<string>("");
  const [indicatorEditorOpen, setIndicatorEditorOpen] = useState(false);
  const [manageIndicatorsOpen, setManageIndicatorsOpen] = useState(false);
  const [editingIndicator, setEditingIndicator] = useState<AssessmentIndicator | null>(null);
  const tabsContainerRef = useRef<HTMLDivElement>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const VALID_TABS = ["tab1", "tab2", "tab3", "tab4", "tab5", "tab6", "tab7", "tab8"];
  const [activeTab, setActiveTabState] = useState<string>(() => {
    const urlTab = searchParams.get("tab");
    if (urlTab && VALID_TABS.includes(urlTab)) return urlTab;
    try {
      const saved = localStorage.getItem("teacher_report_active_tab");
      if (saved && VALID_TABS.includes(saved)) return saved;
    } catch {
      // Ignore storage errors
    }
    return "tab1";
  });
  const setActiveTab = (tab: string) => {
    setActiveTabState(tab);
    try {
      localStorage.setItem("teacher_report_active_tab", tab);
    } catch {
      // Ignore storage errors
    }
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("tab", tab);
        return next;
      },
      { replace: true }
    );
  };
  const [indicatorEditorCategory, setIndicatorEditorCategory] =
    useState<AssessmentIndicator["category"]>("islamic");
  const [kmNarratives, setKmNarratives] = useState<KurikulumMerdekaNarratives>({
    agama: "",
    jati_diri: "",
    literasi_steam: "",
    projek: "",
  });
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});

  const { data: setupData } = useQuery({
    queryKey: ["report-form-setup"],
    queryFn: async () => {
      const [termsRes, classesRes, studentsRes, enrollmentsRes, indicatorsRes] =
        await Promise.all([
          supabase.from("report_terms").select("*").order("created_at", { ascending: false }),
          supabase.from("classes").select("*").order("name", { ascending: true }),
          supabase
            .from("students")
            .select("*")
            .eq("status", "active")
            .order("full_name", { ascending: true }),
          supabase.from("enrollments").select("student_id, class_id").eq("status", "active"),
          supabase
            .from("assessment_indicators")
            .select("*")
            .in("category", ["islamic", "life_skill", "holistic"])
            .eq("is_active", true)
            .order("sort_order", { ascending: true }),
        ]);

      const allClasses = (classesRes.data ?? []) as SchoolClass[];
      const allStudents = (studentsRes.data ?? []) as Student[];
      const enrollments = enrollmentsRes.data ?? [];
      const classes = filterClasses(allClasses);
      const students = filterStudents(allStudents, enrollments, classes);

      return {
        terms: (termsRes.data ?? []) as ReportTerm[],
        classes,
        students,
        enrollments,
        indicators: (indicatorsRes.data ?? []) as unknown as AssessmentIndicator[],
      };
    },
  });

  useEffect(() => {
    if (isRestrictedTeacher && setupData?.classes.length && selectedClassId === "all") {
      setSelectedClassId(setupData.classes[0].id);
    }
  }, [isRestrictedTeacher, setupData?.classes, selectedClassId]);

  useEffect(() => {
    if (!selectedTermId && setupData?.terms.length) {
      setSelectedTermId(setupData.terms[0].id);
    }
  }, [setupData, selectedTermId]);

  const filteredStudents = (setupData?.students ?? []).filter((s) => {
    if (selectedClassId === "all") return true;
    return (setupData?.enrollments ?? []).some(
      (e) => e.student_id === s.id && e.class_id === selectedClassId
    );
  });

  useEffect(() => {
    if (
      filteredStudents.length > 0 &&
      !filteredStudents.some((s) => s.id === selectedStudentId)
    ) {
      setSelectedStudentId(filteredStudents[0].id);
    }
  }, [filteredStudents, selectedStudentId]);

  const selectedStudent =
    filteredStudents.find((s) => s.id === selectedStudentId) ?? null;

  const { data: reportBundle, isFetching: isReportFetching } = useQuery({
    queryKey: ["student-report-detail", selectedStudentId, selectedTermId],
    enabled: Boolean(selectedStudentId && selectedTermId),
    queryFn: async () => {
      const [reportRes, anthroRes, portfolioRes] = await Promise.all([
        supabase
          .from("student_reports")
          .select("*")
          .eq("student_id", selectedStudentId)
          .eq("term_id", selectedTermId)
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from("student_anthropometry")
          .select("*")
          .eq("student_id", selectedStudentId)
          .order("measured_at", { ascending: false }),
        supabase
          .from("student_portfolios")
          .select("*")
          .eq("student_id", selectedStudentId)
          .order("activity_date", { ascending: true, nullsFirst: false })
          .order("created_at", { ascending: true }),
      ]);

      let reportScores: Array<{
        indicator_id: string | null;
        score_value: string;
        teacher_note: string | null;
      }> = [];

      if (reportRes.data) {
        const { data: scoreRows } = await supabase
          .from("student_report_scores")
          .select("*")
          .eq("report_id", reportRes.data.id);
        reportScores = scoreRows ?? [];
      }

      return {
        report: reportRes.data,
        anthroList: (anthroRes.data ?? []) as StudentAnthropometry[],
        portfolios: (portfolioRes.data ?? []) as StudentPortfolio[],
        scores: reportScores,
      };
    },
  });

  const splitBilingualPrayers = (raw?: string | null): { id: string; en: string } => {
    const text = (raw ?? "").trim();
    if (!text) return { id: "", en: "" };
    const paragraphs = text.split(/\r?\n\s*\r?\n/).map((p) => p.trim()).filter(Boolean);
    const isEnglishParagraph = (p: string) =>
      /^(May\s+Allah|May\s+the|We\s+pray|Dear\s+|Allahumma|Our\s+Lord)/i.test(p) ||
      (/\b(the|and|for|growth|character|curiosity|learning|every day|bless)\b/i.test(p) &&
        !/\b(Ya Allah|ananda|semoga|jadikanlah|orang tua|berbakti|shalih)\b/i.test(p));
    const enIndex = paragraphs.findIndex(isEnglishParagraph);
    if (enIndex === -1) return { id: text, en: "" };
    return {
      id: paragraphs.slice(0, enIndex).join("\n\n"),
      en: paragraphs.slice(enIndex).join("\n\n"),
    };
  };

  useEffect(() => {
    if (!selectedStudentId || !selectedTermId || isReportFetching || reportBundle === undefined) {
      return;
    }
    const r = reportBundle?.report;
    const hydrateKey = `${selectedStudentId}::${selectedTermId}::${r?.id ?? "new"}::${
      (r as unknown as { updated_at?: string } | null)?.updated_at ?? ""
    }`;
    if (lastHydratedKeyRef.current === hydrateKey) return;
    lastHydratedKeyRef.current = hydrateKey;

    if (r) {
      setPublishReport(r.status === "published");
      setAttendance({
        present: r.attendance_present ?? 0,
        sick: r.attendance_sick ?? 0,
        permission: r.attendance_excused ?? 0,
        absent: r.attendance_absent ?? 0,
      });
      setGrooming(
        (r.grooming_status as unknown as GroomingRecord) ?? DEFAULT_GROOMING
      );
      setHealthNotes(r.health_notes ?? "");
      setIslamicNotes(r.islamic_notes ?? "");
      const savedTahsin = (r as unknown as { tahsin_progress?: typeof tahsinProgress | null }).tahsin_progress;
      setTahsinProgress({
        start_level: savedTahsin?.start_level ?? "Jilid 1",
        end_level: savedTahsin?.end_level ?? "Jilid 1",
        target_level: savedTahsin?.target_level ?? savedTahsin?.end_level ?? savedTahsin?.start_level ?? "Jilid 1",
        start_page: savedTahsin?.start_page ?? 1,
        current_page: savedTahsin?.current_page ?? 1,
        target_page: savedTahsin?.target_page ?? 40,
        notes: savedTahsin?.notes ?? "",
      });
      const savedTahfizh = (r as unknown as { tahfizh_progress?: typeof tahfizhProgress | null }).tahfizh_progress;
      setTahfizhProgress({
        start_surah_count: savedTahfizh?.start_surah_count ?? 0,
        target_surahs: savedTahfizh?.target_surahs ?? 27,
        memorized_surahs: Array.isArray(savedTahfizh?.memorized_surahs) ? savedTahfizh.memorized_surahs : [],
      });
      setLifeSkillNotes(
        (r as unknown as { life_skill_notes?: string | null }).life_skill_notes ?? ""
      );
      setHolisticNotes(
        (r as unknown as { holistic_notes?: string | null }).holistic_notes ?? ""
      );
      setIntelligences(
        (r.multiple_intelligences as unknown as MultipleIntelligencesScores) ??
          DEFAULT_INTELLIGENCES
      );
      const { id: prayerId, en: prayerEn } = splitBilingualPrayers(r.teacher_prayers);
      setDoaHarapanId(prayerId);
      setDoaHarapanEn(prayerEn);
      const savedKm = (r as unknown as { km_narratives?: Partial<KurikulumMerdekaNarratives> | null }).km_narratives;
      setKmNarratives({
        agama: savedKm?.agama ?? "",
        jati_diri: savedKm?.jati_diri ?? "",
        literasi_steam: savedKm?.literasi_steam ?? "",
        projek: savedKm?.projek ?? "",
      });
    } else {
      setPublishReport(false);
      setAttendance({ present: 0, sick: 0, permission: 0, absent: 0 });
      setGrooming(DEFAULT_GROOMING);
      setHealthNotes("");
      setIslamicNotes("");
      setTahsinProgress({
        start_level: "Jilid 1",
        end_level: "Jilid 1",
        target_level: "Jilid 1",
        start_page: 1,
        current_page: 1,
        target_page: 40,
        notes: "",
      });
      setTahfizhProgress({
        start_surah_count: 0,
        target_surahs: 27,
        memorized_surahs: [],
      });
      setLifeSkillNotes("");
      setHolisticNotes("");
      setIntelligences(DEFAULT_INTELLIGENCES);
      setDoaHarapanId("");
      setDoaHarapanEn("");
      setKmNarratives({ agama: "", jati_diri: "", literasi_steam: "", projek: "" });
    }

    const scoreMap: Record<
      string,
      { score: string; narrative_id: string; narrative_en: string }
    > = {};
    for (const s of reportBundle?.scores ?? []) {
      if (s.indicator_id) {
        scoreMap[s.indicator_id] = {
          score: s.score_value,
          narrative_id: s.teacher_note ?? "",
          narrative_en: "",
        };
      }
    }

    const draftKey = `draft_report_${selectedStudentId}_${selectedTermId || "default"}`;
    const draft = loadFormDraft<{
      scores?: typeof scoreMap;
      islamicNotes?: string;
      lifeSkillNotes?: string;
      holisticNotes?: string;
      doaHarapanId?: string;
      doaHarapanEn?: string;
    }>(draftKey);
    const serverUpdatedMs = (r as unknown as { updated_at?: string } | null)?.updated_at
      ? new Date((r as unknown as { updated_at: string }).updated_at).getTime()
      : 0;

    if (draft?.data && draft.updatedAt > serverUpdatedMs) {
      setScores({ ...scoreMap, ...(draft.data.scores ?? {}) });
      if (draft.data.islamicNotes !== undefined) setIslamicNotes(draft.data.islamicNotes);
      if (draft.data.lifeSkillNotes !== undefined) setLifeSkillNotes(draft.data.lifeSkillNotes);
      if (draft.data.holisticNotes !== undefined) setHolisticNotes(draft.data.holisticNotes);
      if (draft.data.doaHarapanId !== undefined) setDoaHarapanId(draft.data.doaHarapanId);
      if (draft.data.doaHarapanEn !== undefined) setDoaHarapanEn(draft.data.doaHarapanEn);
    } else {
      setScores(scoreMap);
    }
  }, [reportBundle, isReportFetching, selectedStudentId, selectedTermId]);

  useEffect(() => {
    if (!selectedStudentId || !selectedTermId || isReportFetching || !lastHydratedKeyRef.current) {
      return;
    }
    if (
      Object.keys(scores).length === 0 &&
      !islamicNotes.trim() &&
      !lifeSkillNotes.trim() &&
      !holisticNotes.trim() &&
      !doaHarapanId.trim() &&
      !doaHarapanEn.trim()
    ) {
      return;
    }
    saveFormDraft(`draft_report_${selectedStudentId}_${selectedTermId}`, {
      scores,
      islamicNotes,
      lifeSkillNotes,
      holisticNotes,
      doaHarapanId,
      doaHarapanEn,
    });
  }, [
    scores,
    islamicNotes,
    lifeSkillNotes,
    holisticNotes,
    doaHarapanId,
    doaHarapanEn,
    selectedStudentId,
    selectedTermId,
  ]);

  useEffect(() => {
    let active = true;
    const loadUrls = async () => {
      const list = reportBundle?.portfolios ?? [];
      const next: Record<string, string> = {};
      for (const p of list) {
        const { data } = await supabase.storage
          .from("student-portfolios")
          .createSignedUrl(p.photo_path, 3600);
        if (data?.signedUrl) next[p.id] = data.signedUrl;
      }
      if (active) setSignedUrls(next);
    };
    if ((reportBundle?.portfolios ?? []).length > 0) loadUrls();
    else setSignedUrls({});
    return () => {
      active = false;
    };
  }, [reportBundle?.portfolios]);

  const addAnthroMutation = useMutation({
    mutationFn: async () => {
      if (!selectedStudentId) throw new Error("Pilih siswa terlebih dahulu.");
      const extraMetrics =
        newAnthro.custom_label.trim() && newAnthro.custom_value.trim()
          ? { [newAnthro.custom_label.trim()]: newAnthro.custom_value.trim() }
          : null;

      const { error } = await supabase.from("student_anthropometry").insert({
        student_id: selectedStudentId,
        term_id: selectedTermId || null,
        measured_at: newAnthro.measured_at,
        weight_kg: newAnthro.weight_kg ? Number(newAnthro.weight_kg) : null,
        height_cm: newAnthro.height_cm ? Number(newAnthro.height_cm) : null,
        head_circumference_cm: newAnthro.head_circumference_cm
          ? Number(newAnthro.head_circumference_cm)
          : null,
        extra_metrics: extraMetrics,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      if (selectedStudentId) {
        clearFormDraft(`draft_report_${selectedStudentId}_${selectedTermId || "default"}`);
      }
      queryClient.invalidateQueries({
        queryKey: ["student-report-detail", selectedStudentId, selectedTermId],
      });
      setNewAnthro((prev) => ({
        ...prev,
        weight_kg: "",
        height_cm: "",
        head_circumference_cm: "",
        custom_label: "",
        custom_value: "",
      }));
      toast({ title: "Pengukuran Ditambahkan / Measurement Added" });
    },
    onError: (e: Error) =>
      toast({ title: "Gagal / Failed", description: e.message, variant: "destructive" }),
  });

  const deleteAnthroMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("student_anthropometry")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      if (selectedStudentId) {
        clearFormDraft(`draft_report_${selectedStudentId}_${selectedTermId || "default"}`);
      }
      queryClient.invalidateQueries({
        queryKey: ["student-report-detail", selectedStudentId, selectedTermId],
      });
    },
  });

  const togglePortfolioReportMutation = useMutation({
    mutationFn: async ({ id, next }: { id: string; next: boolean }) => {
      const { error } = await supabase
        .from("student_portfolios")
        .update({ include_in_report: next })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      if (selectedStudentId) {
        clearFormDraft(`draft_report_${selectedStudentId}_${selectedTermId || "default"}`);
      }
      queryClient.invalidateQueries({
        queryKey: ["student-report-detail", selectedStudentId, selectedTermId],
      });
    },
  });

  const saveReportMutation = useMutation({
    mutationFn: async () => {
      if (!selectedStudentId || !selectedTermId) {
        throw new Error("Pilih semester dan siswa terlebih dahulu.");
      }

      const targetStatus: ReportStatus = publishReport ? "published" : "draft";
      let reportId = reportBundle?.report?.id;
      if (!reportId) {
        const { data: existingReportRow } = await supabase
          .from("student_reports")
          .select("id")
          .eq("student_id", selectedStudentId)
          .eq("term_id", selectedTermId)
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (existingReportRow?.id) {
          reportId = existingReportRow.id;
        }
      }
      const activeIndicatorIds = (setupData?.indicators ?? []).map((indicator) => indicator.id);
      const activeIndicatorIdSet = new Set(activeIndicatorIds);

      const reportPayload = {
        student_id: selectedStudentId,
        class_id: selectedClassId !== "all" ? selectedClassId : null,
        term_id: selectedTermId,
        status: targetStatus,
        life_skill_notes: lifeSkillNotes.trim() || null,
        holistic_notes: holisticNotes.trim() || null,
        attendance_present: Number(attendance.present) || 0,
        attendance_sick: Number(attendance.sick) || 0,
        attendance_excused: Number(attendance.permission) || 0,
        attendance_absent: Number(attendance.absent) || 0,
        grooming_status: grooming as unknown as Record<string, string>,
        health_notes: healthNotes.trim() || null,
        islamic_notes: islamicNotes.trim() || null,
        tahsin_progress: tahsinProgress as unknown as Record<string, unknown>,
        tahfizh_progress: tahfizhProgress as unknown as Record<string, unknown>,
        multiple_intelligences: intelligences as unknown as Record<string, number>,
        teacher_prayers:
          [doaHarapanId.trim(), doaHarapanEn.trim()].filter(Boolean).join("\n\n") || null,
        km_narratives: kmNarratives as unknown as Record<string, string>,
        updated_at: new Date().toISOString(),
      };

      let savedReport: unknown = null;
      if (reportId) {
        const { data: updated, error } = await supabase
          .from("student_reports")
          .update(reportPayload)
          .eq("id", reportId)
          .select("*")
          .single();
        if (error) throw error;
        savedReport = updated;
        if (activeIndicatorIds.length > 0) {
          const { error: deleteError } = await supabase
            .from("student_report_scores")
            .delete()
            .eq("report_id", reportId)
            .in("indicator_id", activeIndicatorIds);
          if (deleteError) throw deleteError;
        }
      } else {
        const { data: created, error } = await supabase
          .from("student_reports")
          .insert(reportPayload)
          .select("*")
          .single();
        if (error) throw error;
        reportId = created.id;
        savedReport = created;
      }

      const scoreRows = Object.entries(scores)
        .filter(([indicator_id]) => activeIndicatorIdSet.has(indicator_id))
        .map(([indicator_id, val]) => ({
          report_id: reportId!,
          indicator_id,
          score_value: val.score,
          teacher_note:
            [val.narrative_id.trim(), val.narrative_en.trim()].filter(Boolean).join(" / ") ||
            null,
        }));

      if (scoreRows.length > 0) {
        const { error } = await supabase
          .from("student_report_scores")
          .insert(scoreRows);
        if (error) throw error;
      }
      return { savedReport, savedScores: scoreRows };
    },
    onSuccess: (result) => {
      if (selectedStudentId) {
        clearFormDraft(`draft_report_${selectedStudentId}_${selectedTermId || "default"}`);
      }
      (window as unknown as { __hasUnsavedDraft?: boolean }).__hasUnsavedDraft = false;
      if (result?.savedReport) {
        queryClient.setQueryData(
          ["student-report-detail", selectedStudentId, selectedTermId],
          (prev: typeof reportBundle) =>
            prev
              ? {
                  ...prev,
                  report: result.savedReport as NonNullable<typeof reportBundle>["report"],
                  scores: (result.savedScores ?? []) as NonNullable<typeof reportBundle>["scores"],
                }
              : prev
        );
      }
      queryClient.invalidateQueries({
        queryKey: ["student-report-detail", selectedStudentId, selectedTermId],
      });
      queryClient.invalidateQueries({ queryKey: ["official-report-bundle"] });
      toast({
        title: publishReport
          ? "Rapor Diterbitkan / Report Published"
          : "Draf Rapor Tersimpan / Report Draft Saved",
      });
    },
    onError: (e: Error) => {
      toast({
        title: "Gagal menyimpan / Save failed",
        description: e.message,
        variant: "destructive",
      });
    },
  });

  const radarData = MULTIPLE_INTELLIGENCES_META.map((m) => ({
    subject: m.id,
    score: intelligences[m.key],
    fullMark: 5,
  }));

  const islamicGroups = groupBySubCategory(
    (setupData?.indicators ?? []).filter((i) => i.category === "islamic")
  );
  const lifeSkillGroups = groupBySubCategory(
    (setupData?.indicators ?? []).filter((i) => i.category === "life_skill")
  );
  const holisticGroups = groupBySubCategory(
    (setupData?.indicators ?? []).filter((i) => i.category === "holistic")
  );
  const getSubCategories = (category: AssessmentIndicator["category"]) =>
    Array.from(new Set(
      (setupData?.indicators ?? [])
        .filter((indicator) => indicator.category === category)
        .map((indicator) => indicator.sub_category?.trim())
        .filter((value): value is string => Boolean(value))
    )).sort((a, b) => a.localeCompare(b));

  const openIndicatorEditor = (
    category: AssessmentIndicator["category"],
    indicator?: AssessmentIndicator
  ) => {
    setIndicatorEditorCategory(category);
    setEditingIndicator(indicator ?? null);
    setIndicatorEditorOpen(true);
  };

  const reorderIndicatorMutation = useMutation({
    mutationFn: async ({
      category,
      subCategory,
      fromIndex,
      toIndex,
    }: {
      category: AssessmentIndicator["category"];
      subCategory: string;
      fromIndex: number;
      toIndex: number;
    }) => {
      const catItems = (setupData?.indicators ?? []).filter((i) => i.category === category);
      const reordered = computeReorderedCategoryIndicators(
        catItems,
        subCategory,
        fromIndex,
        toIndex
      );
      await persistIndicatorOrder(catItems, reordered);
      return { category, reordered };
    },
    onMutate: async ({ category, subCategory, fromIndex, toIndex }) => {
      await queryClient.cancelQueries({ queryKey: ["report-form-setup"] });
      const prevEntries = queryClient.getQueriesData<typeof setupData>({
        queryKey: ["report-form-setup"],
      });
      queryClient.setQueriesData<typeof setupData>(
        { queryKey: ["report-form-setup"] },
        (prev) => {
          if (!prev?.indicators) return prev;
          const catItems = prev.indicators.filter((i) => i.category === category);
          const reordered = computeReorderedCategoryIndicators(
            catItems,
            subCategory,
            fromIndex,
            toIndex
          );
          const map = new Map(reordered.map((i) => [i.id, i.sort_order]));
          const nextIndicators = prev.indicators
            .map((i) => (map.has(i.id) ? { ...i, sort_order: map.get(i.id)! } : i))
            .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
          return { ...prev, indicators: nextIndicators };
        }
      );
      return { prevEntries };
    },
    onSuccess: () => {
      if (selectedStudentId) {
        clearFormDraft(`draft_report_${selectedStudentId}_${selectedTermId || "default"}`);
      }
      queryClient.invalidateQueries({ queryKey: ["report-form-setup"] });
      toast({ title: "Urutan indikator diperbarui" });
    },
    onError: (err: Error, _vars, ctx) => {
      if (ctx?.prevEntries) {
        for (const [key, data] of ctx.prevEntries) {
          queryClient.setQueryData(key, data);
        }
      }
      toast({
        title: "Gagal mengubah urutan",
        description: err.message,
        variant: "destructive",
      });
    },
  });

  const reorderSubCategoryMutation = useMutation({
    mutationFn: async ({
      category,
      subCategory,
      toIndex,
    }: {
      category: AssessmentIndicator["category"];
      subCategory: string;
      toIndex: number;
    }) => {
      const catItems = (setupData?.indicators ?? []).filter((i) => i.category === category);
      const reordered = computeReorderedSubCategories(catItems, subCategory, toIndex);
      await persistIndicatorOrder(catItems, reordered);
      return { category, reordered };
    },
    onMutate: async ({ category, subCategory, toIndex }) => {
      await queryClient.cancelQueries({ queryKey: ["report-form-setup"] });
      const prevEntries = queryClient.getQueriesData<typeof setupData>({
        queryKey: ["report-form-setup"],
      });
      queryClient.setQueriesData<typeof setupData>(
        { queryKey: ["report-form-setup"] },
        (prev) => {
          if (!prev?.indicators) return prev;
          const catItems = prev.indicators.filter((i) => i.category === category);
          const reordered = computeReorderedSubCategories(catItems, subCategory, toIndex);
          const map = new Map(reordered.map((i) => [i.id, i.sort_order]));
          const nextIndicators = prev.indicators
            .map((i) => (map.has(i.id) ? { ...i, sort_order: map.get(i.id)! } : i))
            .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
          return { ...prev, indicators: nextIndicators };
        }
      );
      return { prevEntries };
    },
    onSuccess: () => {
      if (selectedStudentId) {
        clearFormDraft(`draft_report_${selectedStudentId}_${selectedTermId || "default"}`);
      }
      queryClient.invalidateQueries({ queryKey: ["report-form-setup"] });
      toast({ title: "Urutan sub-kategori diperbarui" });
    },
    onError: (err: Error, _vars, ctx) => {
      if (ctx?.prevEntries) {
        for (const [key, data] of ctx.prevEntries) {
          queryClient.setQueryData(key, data);
        }
      }
      toast({
        title: "Gagal mengubah urutan sub-kategori",
        description: err.message,
        variant: "destructive",
      });
    },
  });

  const deleteIndicatorMutation = useMutation({
    mutationFn: async (target: DeleteTarget) => {
      const ids = target.type === "indicator" ? [target.id] : target.ids;
      await deleteIndicatorsByIds(ids);
      return { target, ids };
    },
    onSuccess: ({ target, ids }) => {
      const idSet = new Set(ids);
      queryClient.setQueriesData<typeof setupData>(
        { queryKey: ["report-form-setup"] },
        (prev) =>
          prev?.indicators
            ? { ...prev, indicators: prev.indicators.filter((i) => !idSet.has(i.id)) }
            : prev
      );
      queryClient.invalidateQueries({ queryKey: ["report-form-setup"] });
      setDeleteTarget(null);
      toast({
        title:
          target.type === "subcategory"
            ? "Sub-kategori berhasil dihapus"
            : "Indikator berhasil dihapus",
      });
    },
    onError: (err: Error) => {
      toast({
        title: "Gagal menghapus",
        description: err.message,
        variant: "destructive",
      });
    },
  });

  return (
    <div className="space-y-6 pb-24">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <BilingualHeading
          idText="Penilaian Rapor Semester"
          enText="Semester Report Assessment"
          subtitleId="Input lengkap kehadiran, antropometri, keislaman, life skill, holistik & doa"
          subtitleEn="Complete semester assessment & multiple intelligences"
        />

        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-teal-900/15">
            <Label htmlFor="publish-toggle" className="text-xs font-semibold cursor-pointer">
              Terbitkan Rapor / Publish
            </Label>
            <Switch
              id="publish-toggle"
              checked={publishReport}
              onCheckedChange={setPublishReport}
            />
          </div>

          <Button
            asChild
            variant="outline"
            className="rounded-xl border-teal-200 bg-white text-teal-800"
          >
            <Link to={`/guru/rapor-preview/${selectedStudentId}`}>
              <Printer className="h-4 w-4 mr-2" />
              Pratinjau / Print
            </Link>
          </Button>

          <Button
            type="button"
            onClick={() => saveReportMutation.mutate()}
            disabled={saveReportMutation.isPending || isReportFetching || !selectedStudentId}
            className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white"
          >
            {saveReportMutation.isPending ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Save className="h-4 w-4 mr-2" />
            )}
            Simpan Rapor / Save
          </Button>
        </div>
      </div>

      {/* Top Selection Bar */}
      <Card className="montessori-card">
        <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <Label className="text-xs">Semester / Report Term</Label>
            <Select value={selectedTermId} onValueChange={setSelectedTermId}>
              <SelectTrigger className="rounded-xl">
                <SelectValue placeholder="Pilih semester..." />
              </SelectTrigger>
              <SelectContent>
                {(setupData?.terms ?? []).map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Kelas / Class</Label>
            <Select value={selectedClassId} onValueChange={setSelectedClassId}>
              <SelectTrigger className="rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {!isRestrictedTeacher && (
                  <SelectItem value="all">Semua Kelas / All</SelectItem>
                )}
                {(setupData?.classes ?? []).map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Siswa / Student</Label>
            <Select value={selectedStudentId} onValueChange={setSelectedStudentId}>
              <SelectTrigger className="rounded-xl">
                <SelectValue placeholder="Pilih siswa..." />
              </SelectTrigger>
              <SelectContent>
                {filteredStudents.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.full_name} ({s.nis})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {selectedStudent && (
        <div className="rounded-xl border border-teal-200 bg-teal-50/60 px-4 py-2 text-xs sm:text-sm font-medium text-teal-900 flex items-center justify-between gap-2">
          <span>
            Sedang mengisi: <strong>{selectedStudent.full_name}</strong>
            {selectedClassId !== "all" &&
              setupData?.classes.find((c) => c.id === selectedClassId)?.name &&
              ` — ${setupData.classes.find((c) => c.id === selectedClassId)!.name}`}
          </span>
        </div>
      )}

      <div className="flex justify-end">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setManageIndicatorsOpen(true)}
          className="rounded-xl border-teal-200 text-teal-800 hover:bg-teal-50 text-xs"
        >
          <SlidersHorizontal className="h-3.5 w-3.5 mr-1.5" />
          Kelola Indikator (ON / OFF)
        </Button>
      </div>

      {/* 5 Tabs */}
      <div ref={tabsContainerRef}>
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <div className="sticky top-[57px] sm:top-[61px] z-30 bg-[#F7F4EC]/95 backdrop-blur-sm py-2 border-b border-teal-900/10 w-full overflow-x-auto">
          <TabsList className="inline-flex w-max sm:w-auto h-auto p-1 bg-[#EFEAE0] rounded-2xl gap-1">
          <TabsTrigger value="tab1" className="rounded-xl py-2 px-3 text-xs font-semibold">
            1. Identitas, Kehadiran &amp; Antropometri
          </TabsTrigger>
          <TabsTrigger value="tab2" className="rounded-xl py-2 px-3 text-xs font-semibold">
            2. Keislaman / Islamic
          </TabsTrigger>
          <TabsTrigger value="tab3" className="rounded-xl py-2 px-3 text-xs font-semibold">
            3. Praktik Life Skill
          </TabsTrigger>
          <TabsTrigger value="tab4" className="rounded-xl py-2 px-3 text-xs font-semibold">
            4. Holistik &amp; Kecerdasan Majemuk
          </TabsTrigger>
          <TabsTrigger value="tab5" className="rounded-xl py-2 px-3 text-xs font-semibold">
            5. Doa &amp; Harapan / <span className="italic">Prayers &amp; Hopes</span>
          </TabsTrigger>
          </TabsList>
        </div>

        {/* TAB 1 */}
        <TabsContent value="tab1" className="mt-4 space-y-5">
          {selectedStudent && (
            <Card className="montessori-card">
              <CardContent className="p-4 flex items-center gap-4">
                <StudentAvatar
                  name={selectedStudent.full_name}
                  photoUrl={selectedStudent.photo_url}
                  metadata={selectedStudent.metadata}
                  size="lg"
                />
                <div>
                  <p className="font-bold text-slate-900">{selectedStudent.full_name}</p>
                  <p className="text-xs text-slate-500">
                    NIS: {selectedStudent.nis} • {formatGenderFull(selectedStudent.gender)} •{" "}
                    {selectedStudent.birth_place || "—"},{" "}
                    {selectedStudent.birth_date || "—"}
                  </p>
                </div>
              </CardContent>
            </Card>
          )}

          <Card className="montessori-card">
            <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2">
              <CardTitle className="text-sm font-bold text-slate-800">
                Rekap Kehadiran / Attendance Summary (Hari / Days)
              </CardTitle>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={async () => {
                  if (!selectedStudentId) return;
                  const q = (supabase as unknown as {
                    from: (t: string) => {
                      select: (c: string) => {
                        eq: (k: string, v: string) => Promise<{
                          data: Array<{ status: string; term_id?: string | null }> | null;
                        }>;
                      };
                    };
                  })
                    .from("student_attendance")
                    .select("status, term_id")
                    .eq("student_id", selectedStudentId);
                  const { data } = await q;
                  const rows = (data ?? []).filter(
                    (r) => !selectedTermId || !r.term_id || r.term_id === selectedTermId
                  );
                  setAttendance({
                    present: rows.filter((r) => r.status === "H").length,
                    sick: rows.filter((r) => r.status === "S").length,
                    permission: rows.filter((r) => r.status === "I").length,
                    absent: rows.filter((r) => r.status === "A").length,
                  });
                  toast({ title: "Rekap kehadiran diambil dari data absensi" });
                }}
                className="h-7 px-2.5 rounded-lg border-teal-300 text-teal-800 hover:bg-teal-50 text-xs"
              >
                Ambil dari Absensi
              </Button>
            </CardHeader>
            <CardContent className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Hadir / Present</Label>
                <Input
                  type="number"
                  min={0}
                  value={attendance.present}
                  onChange={(e) =>
                    setAttendance((a) => ({ ...a, present: Number(e.target.value) || 0 }))
                  }
                  className="rounded-xl"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Sakit / Sick</Label>
                <Input
                  type="number"
                  min={0}
                  value={attendance.sick}
                  onChange={(e) =>
                    setAttendance((a) => ({ ...a, sick: Number(e.target.value) || 0 }))
                  }
                  className="rounded-xl"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Izin / Permission</Label>
                <Input
                  type="number"
                  min={0}
                  value={attendance.permission}
                  onChange={(e) =>
                    setAttendance((a) => ({
                      ...a,
                      permission: Number(e.target.value) || 0,
                    }))
                  }
                  className="rounded-xl"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Tanpa Ket. / Absent</Label>
                <Input
                  type="number"
                  min={0}
                  value={attendance.absent}
                  onChange={(e) =>
                    setAttendance((a) => ({ ...a, absent: Number(e.target.value) || 0 }))
                  }
                  className="rounded-xl"
                />
              </div>
            </CardContent>
          </Card>

          {/* Grooming Status Pills */}
          <Card className="montessori-card">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-bold text-slate-800">
                Kebersihan &amp; Kerapian Diri / Grooming Status
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(
                [
                  { key: "hair", label: "Rambut / Hair" },
                  { key: "ears", label: "Telinga / Ears" },
                  { key: "nails", label: "Kuku / Nails" },
                  { key: "teeth", label: "Gigi / Teeth" },
                ] as const
              ).map((item) => (
                <div
                  key={item.key}
                  className="p-3 rounded-xl border border-slate-200/80 bg-[#FAF8F3] space-y-2"
                >
                  <p className="text-xs font-bold text-slate-800">{item.label}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {GROOMING_OPTIONS.map((opt) => {
                      const meta = GROOMING_STATUS_META[opt];
                      const active = grooming[item.key] === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() =>
                            setGrooming((g) => ({ ...g, [item.key]: opt }))
                          }
                          className={cn(
                            "px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all",
                            active
                              ? meta.activeClass
                              : "bg-white text-slate-600 border-slate-200 hover:border-teal-300"
                          )}
                        >
                          {meta.id} / {meta.en}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Dynamic Anthropometry Table + Form */}
          <Card className="montessori-card">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-bold text-slate-800">
                Riwayat Antropometri &amp; Kesehatan / Anthropometry &amp; Health Notes
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 items-end p-3.5 rounded-xl bg-[#FAF8F3] border border-slate-200/70">
                <div className="space-y-1">
                  <Label className="text-[11px]">Tanggal / Date</Label>
                  <Input
                    type="date"
                    value={newAnthro.measured_at}
                    onChange={(e) =>
                      setNewAnthro((a) => ({ ...a, measured_at: e.target.value }))
                    }
                    className="rounded-xl bg-white text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">BB (kg) / Weight</Label>
                  <Input
                    type="number"
                    step="0.1"
                    placeholder="16.5"
                    value={newAnthro.weight_kg}
                    onChange={(e) =>
                      setNewAnthro((a) => ({ ...a, weight_kg: e.target.value }))
                    }
                    className="rounded-xl bg-white text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">TB (cm) / Height</Label>
                  <Input
                    type="number"
                    step="0.1"
                    placeholder="105.0"
                    value={newAnthro.height_cm}
                    onChange={(e) =>
                      setNewAnthro((a) => ({ ...a, height_cm: e.target.value }))
                    }
                    className="rounded-xl bg-white text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">LK (cm) / Head</Label>
                  <Input
                    type="number"
                    step="0.1"
                    placeholder="49.5"
                    value={newAnthro.head_circumference_cm}
                    onChange={(e) =>
                      setNewAnthro((a) => ({
                        ...a,
                        head_circumference_cm: e.target.value,
                      }))
                    }
                    className="rounded-xl bg-white text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Metrik Lain / Custom</Label>
                  <Input
                    placeholder="LILA: 16 cm"
                    value={
                      newAnthro.custom_label
                        ? `${newAnthro.custom_label}:${newAnthro.custom_value}`
                        : ""
                    }
                    onChange={(e) => {
                      const [lbl, val] = e.target.value.split(":");
                      setNewAnthro((a) => ({
                        ...a,
                        custom_label: lbl ?? "",
                        custom_value: val ?? "",
                      }));
                    }}
                    className="rounded-xl bg-white text-xs"
                  />
                </div>
                <Button
                  type="button"
                  onClick={() => addAnthroMutation.mutate()}
                  disabled={addAnthroMutation.isPending || !selectedStudentId}
                  className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs"
                >
                  <Plus className="h-3.5 w-3.5 mr-1" />
                  Tambah
                </Button>
              </div>

              {(reportBundle?.anthroList ?? []).length > 0 && (
                <div className="space-y-2">
                  {(reportBundle?.anthroList ?? []).map((row) => (
                    <div
                      key={row.id}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 text-xs"
                    >
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="font-semibold text-slate-800">
                          {row.measured_at}
                        </span>
                        <span>BB: {row.weight_kg ?? "—"} kg</span>
                        <span>TB: {row.height_cm ?? "—"} cm</span>
                        <span>LK: {row.head_circumference_cm ?? "—"} cm</span>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => deleteAnthroMutation.mutate(row.id)}
                        className="text-red-600 hover:bg-red-50 rounded-lg h-7 px-2"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">
                  Catatan Kesehatan / Health Notes
                </Label>
                <Textarea
                  rows={2}
                  value={healthNotes}
                  onChange={(e) => setHealthNotes(e.target.value)}
                  placeholder="Catatan kondisi kesehatan, alergi, atau perkembangan fisik..."
                  className="rounded-xl bg-white"
                />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: ISLAMIC */}
        <TabsContent value="tab2" className="mt-4 space-y-4">
          {selectedStudent && (
        <div className="rounded-xl border border-teal-200 bg-teal-50/60 px-4 py-2 text-xs sm:text-sm font-medium text-teal-900 flex items-center justify-between gap-2">
          <span>
            Sedang mengisi: <strong>{selectedStudent.full_name}</strong>
            {selectedClassId !== "all" &&
              setupData?.classes.find((c) => c.id === selectedClassId)?.name &&
              ` — ${setupData.classes.find((c) => c.id === selectedClassId)!.name}`}
          </span>
        </div>
      )}

      <div className="flex justify-end">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => openIndicatorEditor("islamic")}
              className="rounded-xl border-teal-200 text-teal-800 hover:bg-teal-50"
            >
              <Plus className="h-4 w-4 mr-1.5" />
              Tambah Indikator
            </Button>
          </div>
          <Card className="montessori-card">
            <CardContent className="p-5 space-y-6">
              {islamicGroups.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-6">
                  Belum ada indikator kategori <code>islamic</code>.
                </p>
              ) : (
                islamicGroups.map(([subCat, items], subIdx) => (
                  <div key={subCat} className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-teal-800 bg-teal-50 px-3 py-1.5 rounded-lg inline-block">
                        {subCat.replace(/_/g, " ")}
                      </h3>
                      <SubCategoryReorderControls
                        index={subIdx}
                        total={islamicGroups.length}
                        disabled={reorderSubCategoryMutation.isPending}
                        onMove={(toIndex) =>
                          reorderSubCategoryMutation.mutate({
                            category: "islamic",
                            subCategory: subCat,
                            toIndex,
                          })
                        }
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        title="Hapus sub-kategori"
                        onClick={() =>
                          setDeleteTarget({
                            type: "subcategory",
                            subCategory: subCat.replace(/_/g, " "),
                            ids: items.map((i) => i.id),
                          })
                        }
                        className="h-7 w-7 text-slate-400 hover:text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                    <div className="space-y-3">
                      {items.map((ind) => {
                        const current = scores[ind.id] ?? {
                          score: "practicing",
                          narrative_id: "",
                          narrative_en: "",
                        };
                        return (
                          <div
                            key={ind.id}
                            className="p-4 rounded-xl border border-slate-200 bg-[#FAF8F3] space-y-2.5"
                          >
                            <div className="flex flex-col gap-3">
                              <div className="w-full break-words">
                                <p className="text-sm font-semibold text-slate-900">
                                  {formatSalawat(ind.title_id)}
                                </p>
                                <p className="text-xs text-teal-700 font-medium italic">
                                  {formatSalawat(ind.title_en)}
                                </p>
                              </div>
                              <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-1.5 w-full sm:w-auto">
                                {ISLAMIC_STAGES.map((st) => {
                                  const meta = ISLAMIC_STAGE_META[st];
                                  const active = scores[ind.id]?.score === st;
                                  return (
                                    <button
                                      key={st}
                                      type="button"
                                      onClick={() =>
                                        setScores((prev) => ({
                                          ...prev,
                                          [ind.id]: { ...current, score: st },
                                        }))
                                      }
                                      className={cn(
                                        "min-h-[38px] px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border transition-all",
                                        active
                                          ? meta.activeClass
                                          : "bg-white text-slate-600 border-slate-200 hover:border-teal-300"
                                      )}
                                    >
                                      {meta.id} / {meta.en}
                                    </button>
                                  );
                                })}
                              </div>
                              <div className="pt-2 border-t border-slate-200/70 flex items-center justify-end gap-1">
                                <IndicatorReorderControls
                                  index={items.findIndex((x) => x.id === ind.id)}
                                  total={items.length}
                                  disabled={reorderIndicatorMutation.isPending}
                                  onMove={(toIndex) =>
                                    reorderIndicatorMutation.mutate({
                                      category: "islamic",
                                      subCategory: ind.sub_category || "Umum",
                                      fromIndex: items.findIndex((x) => x.id === ind.id),
                                      toIndex,
                                    })
                                  }
                                />
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  aria-label={`Edit ${ind.title_id}`}
                                  title="Edit indikator"
                                  onClick={() => openIndicatorEditor("islamic", ind)}
                                  className="h-8 w-8 text-slate-500 hover:text-teal-700"
                                >
                                  <Edit2 className="h-4 w-4" />
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  aria-label={`Hapus ${ind.title_id}`}
                                  title="Hapus indikator"
                                  onClick={() =>
                                    setDeleteTarget({
                                      type: "indicator",
                                      id: ind.id,
                                      title: ind.title_id,
                                    })
                                  }
                                  className="h-8 w-8 text-slate-400 hover:text-red-600 hover:bg-red-50"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}

              {/* Capaian Tahsin & Tahfizh Al-Qur'an */}
              <div className="pt-3 border-t border-slate-100 space-y-4">
                <h4 className="text-sm font-bold text-teal-900">
                  Capaian Tahsin &amp; Tahfizh Al-Qur&apos;an
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-xl border border-teal-200 bg-teal-50/30 p-3.5 space-y-3">
                    <p className="text-xs font-bold text-teal-900">Tahsin / Tilawah</p>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label className="text-[11px]">Level Awal</Label>
                        <Select
                          value={tahsinProgress.start_level}
                          onValueChange={(v) =>
                            setTahsinProgress((p) => ({ ...p, start_level: v }))
                          }
                        >
                          <SelectTrigger className="rounded-xl bg-white h-9 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {TAHSIN_LEVELS.map((lvl) => (
                              <SelectItem key={lvl} value={lvl}>
                                {lvl}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px]">Level Akhir</Label>
                        <Select
                          value={tahsinProgress.end_level}
                          onValueChange={(v) =>
                            setTahsinProgress((p) => ({ ...p, end_level: v }))
                          }
                        >
                          <SelectTrigger className="rounded-xl bg-white h-9 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {TAHSIN_LEVELS.map((lvl) => (
                              <SelectItem key={lvl} value={lvl}>
                                {lvl}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px]">Halaman Awal</Label>
                        <Input
                          type="number"
                          min={0}
                          value={tahsinProgress.start_page}
                          onChange={(e) =>
                            setTahsinProgress((p) => ({
                              ...p,
                              start_page: Number(e.target.value) || 0,
                            }))
                          }
                          className="rounded-xl bg-white h-9 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px]">Halaman Akhir</Label>
                        <Input
                          type="number"
                          min={0}
                          value={tahsinProgress.current_page}
                          onChange={(e) =>
                            setTahsinProgress((p) => ({
                              ...p,
                              current_page: Number(e.target.value) || 0,
                            }))
                          }
                          className="rounded-xl bg-white h-9 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px]">Target Level</Label>
                        <Select
                          value={tahsinProgress.target_level}
                          onValueChange={(v) =>
                            setTahsinProgress((p) => ({ ...p, target_level: v }))
                          }
                        >
                          <SelectTrigger className="rounded-xl bg-white h-9 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {TAHSIN_LEVELS.map((lvl) => (
                              <SelectItem key={lvl} value={lvl}>
                                {lvl}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px]">Target Halaman</Label>
                        <Input
                          type="number"
                          min={1}
                          value={tahsinProgress.target_page}
                          onChange={(e) =>
                            setTahsinProgress((p) => ({
                              ...p,
                              target_page: Number(e.target.value) || 1,
                            }))
                          }
                          className="rounded-xl bg-white h-9 text-xs"
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <Label className="text-[11px]">Catatan Makhraj &amp; Kelancaran</Label>
                        <AutoDraftNoteButton
                          currentValue={tahsinProgress.notes}
                          onGenerate={() => {
                            const studentName =
                              (setupData?.students ?? []).find((s) => s.id === selectedStudentId)
                                ?.full_name || "Ananda";
                            return generateTahsinNoteDraft({
                              studentName,
                              startLevel: tahsinProgress.start_level,
                              endLevel: tahsinProgress.end_level,
                              targetLevel: tahsinProgress.target_level,
                              startPage: Number(tahsinProgress.start_page) || 1,
                              currentPage: Number(tahsinProgress.current_page) || 1,
                              targetPage: Number(tahsinProgress.target_page) || 1,
                            });
                          }}
                          onApply={(val) =>
                            setTahsinProgress((p) => ({ ...p, notes: val }))
                          }
                        />
                      </div>
                      <Textarea
                        rows={2}
                        value={tahsinProgress.notes}
                        onChange={(e) =>
                          setTahsinProgress((p) => ({ ...p, notes: e.target.value }))
                        }
                        placeholder="Contoh: Makhraj huruf jelas, bacaan lancar"
                        className="rounded-xl bg-white text-xs"
                      />
                    </div>
                  </div>

                  <div className="rounded-xl border border-amber-200 bg-amber-50/30 p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-amber-900">Tahfizh Juz 30</p>
                      <span className="text-[11px] font-semibold text-amber-800">
                        {tahfizhProgress.memorized_surahs.length} / {tahfizhProgress.target_surahs}{" "}
                        Surat (
                        {tahfizhProgress.target_surahs > 0
                          ? Math.min(
                              100,
                              Math.round(
                                (tahfizhProgress.memorized_surahs.length /
                                  tahfizhProgress.target_surahs) *
                                  100
                              )
                            )
                          : 0}
                        %)
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label className="text-[11px]">Awal (Jumlah Surat)</Label>
                        <Input
                          type="number"
                          min={0}
                          max={37}
                          value={tahfizhProgress.start_surah_count}
                          onChange={(e) =>
                            setTahfizhProgress((p) => ({
                              ...p,
                              start_surah_count: Number(e.target.value) || 0,
                            }))
                          }
                          className="rounded-xl bg-white h-9 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px]">Target Surat</Label>
                        <Input
                          type="number"
                          min={1}
                          max={37}
                          value={tahfizhProgress.target_surahs}
                          onChange={(e) =>
                            setTahfizhProgress((p) => ({
                              ...p,
                              target_surahs: Number(e.target.value) || 1,
                            }))
                          }
                          className="rounded-xl bg-white h-9 text-xs"
                        />
                      </div>
                    </div>
                    <div className="max-h-36 overflow-y-auto flex flex-wrap gap-1.5 pt-1">
                      {JUZ_30_SURAHS.map((surah) => {
                        const checked = tahfizhProgress.memorized_surahs.includes(surah);
                        return (
                          <button
                            key={surah}
                            type="button"
                            onClick={() =>
                              setTahfizhProgress((p) => ({
                                ...p,
                                memorized_surahs: checked
                                  ? p.memorized_surahs.filter((s) => s !== surah)
                                  : [...p.memorized_surahs, surah],
                              }))
                            }
                            className={`px-2 py-1 rounded-lg text-[11px] border transition-colors ${
                              checked
                                ? "bg-amber-600 text-white border-amber-600 font-semibold"
                                : "bg-white text-slate-700 border-slate-200 hover:bg-amber-50"
                            }`}
                          >
                            {surah}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-2 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label className="text-xs font-semibold">
                    Catatan Guru Keislaman / Teacher&apos;s Islamic Notes
                  </Label>
                  <AutoDraftNoteButton
                    currentValue={islamicNotes}
                    onGenerate={() => {
                      const studentName =
                        (setupData?.students ?? []).find((s) => s.id === selectedStudentId)
                          ?.full_name || "Ananda";
                      return generatePedagogicalNoteDraft({
                        studentName,
                        aspect: "islamic",
                        indicators: (setupData?.indicators ?? [])
                          .filter((i) => i.category === "islamic")
                          .map((ind) => ({
                            title_id: ind.title_id,
                            sub_category: ind.sub_category,
                            score: scores[ind.id]?.score ?? null,
                          })),
                        tahsinTahfizh: {
                          startLevel: tahsinProgress.start_level,
                          endLevel: tahsinProgress.end_level,
                          startPage: Number(tahsinProgress.start_page) || undefined,
                          endPage: Number(tahsinProgress.current_page) || undefined,
                          targetPage: Number(tahsinProgress.target_page) || undefined,
                          startSurahCount: Number(tahfizhProgress.start_surah_count) || 0,
                          endSurahCount: tahfizhProgress.memorized_surahs.length,
                          targetSurahCount: Number(tahfizhProgress.target_surahs) || 27,
                          memorizedSurahs: tahfizhProgress.memorized_surahs,
                        },
                      });
                    }}
                    onApply={setIslamicNotes}
                  />
                </div>
                <Textarea
                  rows={3}
                  value={islamicNotes}
                  onChange={(e) => setIslamicNotes(e.target.value)}
                  placeholder="Catatan perkembangan ibadah, adab, dan hafalan ananda..."
                  className="rounded-xl bg-white"
                />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: LIFE SKILL */}
        <TabsContent value="tab3" className="mt-4 space-y-4">
          {selectedStudent && (
        <div className="rounded-xl border border-teal-200 bg-teal-50/60 px-4 py-2 text-xs sm:text-sm font-medium text-teal-900 flex items-center justify-between gap-2">
          <span>
            Sedang mengisi: <strong>{selectedStudent.full_name}</strong>
            {selectedClassId !== "all" &&
              setupData?.classes.find((c) => c.id === selectedClassId)?.name &&
              ` — ${setupData.classes.find((c) => c.id === selectedClassId)!.name}`}
          </span>
        </div>
      )}

      <div className="flex justify-end">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => openIndicatorEditor("life_skill")}
              className="rounded-xl border-teal-200 text-teal-800 hover:bg-teal-50"
            >
              <Plus className="h-4 w-4 mr-1.5" />
              Tambah Indikator
            </Button>
          </div>
          <Card className="montessori-card">
            <CardContent className="p-5 space-y-6">
              {lifeSkillGroups.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-6">
                  Belum ada indikator kategori <code>life_skill</code>.
                </p>
              ) : (
                lifeSkillGroups.map(([subCat, items], subIdx) => (
                  <div key={subCat} className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-teal-800 bg-teal-50 px-3 py-1.5 rounded-lg inline-block">
                        {subCat.replace(/_/g, " ")}
                      </h3>
                      <SubCategoryReorderControls
                        index={subIdx}
                        total={lifeSkillGroups.length}
                        disabled={reorderSubCategoryMutation.isPending}
                        onMove={(toIndex) =>
                          reorderSubCategoryMutation.mutate({
                            category: "life_skill",
                            subCategory: subCat,
                            toIndex,
                          })
                        }
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        title="Hapus sub-kategori"
                        onClick={() =>
                          setDeleteTarget({
                            type: "subcategory",
                            subCategory: subCat.replace(/_/g, " "),
                            ids: items.map((i) => i.id),
                          })
                        }
                        className="h-7 w-7 text-slate-400 hover:text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                    <div className="space-y-3">
                      {items.map((ind) => {
                        const current = scores[ind.id] ?? {
                          score: "willing_to_try",
                          narrative_id: "",
                          narrative_en: "",
                        };
                        return (
                          <div
                            key={ind.id}
                            className="p-4 rounded-xl border border-slate-200 bg-[#FAF8F3] flex flex-col gap-3"
                          >
                            <div className="w-full break-words">
                              <p className="text-sm font-semibold text-slate-900">
                                {ind.title_id}
                              </p>
                              <p className="text-xs text-teal-700 font-medium italic">
                                {ind.title_en}
                              </p>
                            </div>
                            <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-1.5 w-full sm:w-auto">
                              {MASTERY_STAGES.map((st) => {
                                const meta = MASTERY_STAGE_META[st];
                                const active = scores[ind.id]?.score === st;
                                return (
                                  <button
                                    key={st}
                                    type="button"
                                    onClick={() =>
                                      setScores((prev) => ({
                                        ...prev,
                                        [ind.id]: { ...current, score: st },
                                      }))
                                    }
                                    className={cn(
                                      "min-h-[38px] px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border transition-all",
                                      active
                                        ? meta.activeClass
                                        : "bg-white text-slate-600 border-slate-200 hover:border-teal-300"
                                    )}
                                  >
                                    {meta.id} / {meta.en}
                                  </button>
                                );
                              })}
                            </div>
                            <div className="pt-2 border-t border-slate-200/70 flex items-center justify-end gap-1">
                              <IndicatorReorderControls
                                index={items.findIndex((x) => x.id === ind.id)}
                                total={items.length}
                                disabled={reorderIndicatorMutation.isPending}
                                onMove={(toIndex) =>
                                  reorderIndicatorMutation.mutate({
                                    category: "life_skill",
                                    subCategory: ind.sub_category || "Umum",
                                    fromIndex: items.findIndex((x) => x.id === ind.id),
                                    toIndex,
                                  })
                                }
                              />
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                aria-label={`Edit ${ind.title_id}`}
                                title="Edit indikator"
                                onClick={() => openIndicatorEditor("life_skill", ind)}
                                className="h-8 w-8 text-slate-500 hover:text-teal-700"
                              >
                                <Edit2 className="h-4 w-4" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                aria-label={`Hapus ${ind.title_id}`}
                                title="Hapus indikator"
                                onClick={() =>
                                  setDeleteTarget({
                                    type: "indicator",
                                    id: ind.id,
                                    title: ind.title_id,
                                  })
                                }
                                className="h-8 w-8 text-slate-400 hover:text-red-600 hover:bg-red-50"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}

              <div className="pt-2 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label className="text-xs font-semibold">
                    Catatan Guru Life Skill / Practical Life Notes
                  </Label>
                  <AutoDraftNoteButton
                    currentValue={lifeSkillNotes}
                    onGenerate={() => {
                      const studentName =
                        (setupData?.students ?? []).find((s) => s.id === selectedStudentId)
                          ?.full_name || "Ananda";
                      return generatePedagogicalNoteDraft({
                        studentName,
                        aspect: "life_skill",
                        indicators: (setupData?.indicators ?? [])
                          .filter((i) => i.category === "life_skill")
                          .map((ind) => ({
                            title_id: ind.title_id,
                            sub_category: ind.sub_category,
                            score: scores[ind.id]?.score ?? null,
                          })),
                      });
                    }}
                    onApply={setLifeSkillNotes}
                  />
                </div>
                <Textarea
                  rows={3}
                  value={lifeSkillNotes}
                  onChange={(e) => setLifeSkillNotes(e.target.value)}
                  className="rounded-xl bg-white"
                />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 4: HOLISTIC & MULTIPLE INTELLIGENCES */}
        <TabsContent value="tab4" className="mt-4 space-y-6">
          {selectedStudent && (
        <div className="rounded-xl border border-teal-200 bg-teal-50/60 px-4 py-2 text-xs sm:text-sm font-medium text-teal-900 flex items-center justify-between gap-2">
          <span>
            Sedang mengisi: <strong>{selectedStudent.full_name}</strong>
            {selectedClassId !== "all" &&
              setupData?.classes.find((c) => c.id === selectedClassId)?.name &&
              ` — ${setupData.classes.find((c) => c.id === selectedClassId)!.name}`}
          </span>
        </div>
      )}

      <div className="flex justify-end">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => openIndicatorEditor("holistic")}
              className="rounded-xl border-teal-200 text-teal-800 hover:bg-teal-50"
            >
              <Plus className="h-4 w-4 mr-1.5" />
              Tambah Indikator
            </Button>
          </div>
          <Card className="montessori-card">
            <CardContent className="p-5 space-y-6">
              {holisticGroups.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-6">
                  Belum ada indikator kategori <code>holistic</code>.
                </p>
              ) : (
                holisticGroups.map(([subCat, items], subIdx) => (
                  <div key={subCat} className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-teal-800 bg-teal-50 px-3 py-1.5 rounded-lg inline-block">
                        {subCat.replace(/_/g, " ")}
                      </h3>
                      <SubCategoryReorderControls
                        index={subIdx}
                        total={holisticGroups.length}
                        disabled={reorderSubCategoryMutation.isPending}
                        onMove={(toIndex) =>
                          reorderSubCategoryMutation.mutate({
                            category: "holistic",
                            subCategory: subCat,
                            toIndex,
                          })
                        }
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        title="Hapus sub-kategori"
                        onClick={() =>
                          setDeleteTarget({
                            type: "subcategory",
                            subCategory: subCat.replace(/_/g, " "),
                            ids: items.map((i) => i.id),
                          })
                        }
                        className="h-7 w-7 text-slate-400 hover:text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                    <div className="space-y-3">
                      {items.map((ind) => {
                        const current = scores[ind.id] ?? {
                          score: "willing_to_try",
                          narrative_id: "",
                          narrative_en: "",
                        };
                        return (
                          <div
                            key={ind.id}
                            className="p-4 rounded-xl border border-slate-200 bg-[#FAF8F3] flex flex-col gap-3"
                          >
                            <div className="w-full break-words">
                              <p className="text-sm font-semibold text-slate-900">
                                {ind.title_id}
                              </p>
                              <p className="text-xs text-teal-700 font-medium italic">
                                {ind.title_en}
                              </p>
                            </div>
                            <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-1.5 w-full sm:w-auto">
                              {MASTERY_STAGES.map((st) => {
                                const meta = MASTERY_STAGE_META[st];
                                const active = scores[ind.id]?.score === st;
                                return (
                                  <button
                                    key={st}
                                    type="button"
                                    onClick={() =>
                                      setScores((prev) => ({
                                        ...prev,
                                        [ind.id]: { ...current, score: st },
                                      }))
                                    }
                                    className={cn(
                                      "min-h-[38px] px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border transition-all",
                                      active
                                        ? meta.activeClass
                                        : "bg-white text-slate-600 border-slate-200 hover:border-teal-300"
                                    )}
                                  >
                                    {meta.id} / {meta.en}
                                  </button>
                                );
                              })}
                            </div>
                            <div className="pt-2 border-t border-slate-200/70 flex items-center justify-end gap-1">
                              <IndicatorReorderControls
                                index={items.findIndex((x) => x.id === ind.id)}
                                total={items.length}
                                disabled={reorderIndicatorMutation.isPending}
                                onMove={(toIndex) =>
                                  reorderIndicatorMutation.mutate({
                                    category: "holistic",
                                    subCategory: ind.sub_category || "Umum",
                                    fromIndex: items.findIndex((x) => x.id === ind.id),
                                    toIndex,
                                  })
                                }
                              />
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                aria-label={`Edit ${ind.title_id}`}
                                title="Edit indikator"
                                onClick={() => openIndicatorEditor("holistic", ind)}
                                className="h-8 w-8 text-slate-500 hover:text-teal-700"
                              >
                                <Edit2 className="h-4 w-4" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                aria-label={`Hapus ${ind.title_id}`}
                                title="Hapus indikator"
                                onClick={() =>
                                  setDeleteTarget({
                                    type: "indicator",
                                    id: ind.id,
                                    title: ind.title_id,
                                  })
                                }
                                className="h-8 w-8 text-slate-400 hover:text-red-600 hover:bg-red-50"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}

              <div className="pt-2 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label className="text-xs font-semibold">
                    Catatan Guru Aspek Holistik / Holistic Notes
                  </Label>
                  <AutoDraftNoteButton
                    currentValue={holisticNotes}
                    onGenerate={() => {
                      const studentName =
                        (setupData?.students ?? []).find((s) => s.id === selectedStudentId)
                          ?.full_name || "Ananda";
                      return generatePedagogicalNoteDraft({
                        studentName,
                        aspect: "holistic",
                        indicators: (setupData?.indicators ?? [])
                          .filter((i) => i.category === "holistic")
                          .map((ind) => ({
                            title_id: ind.title_id,
                            sub_category: ind.sub_category,
                            score: scores[ind.id]?.score ?? null,
                          })),
                      });
                    }}
                    onApply={setHolisticNotes}
                  />
                </div>
                <Textarea
                  rows={2}
                  value={holisticNotes}
                  onChange={(e) => setHolisticNotes(e.target.value)}
                  className="rounded-xl bg-white"
                />
              </div>
            </CardContent>
          </Card>

          {/* 8 Multiple Intelligences + Live Radar Preview */}
          <Card className="montessori-card">
            <CardHeader className="pb-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <CardTitle className="text-base font-bold text-slate-800">
                Profil Kecerdasan Majemuk (1–5) / Multiple Intelligences Profile
              </CardTitle>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={async () => {
                  // Also fetch latest Bagian II (habituation_checklist) scores + indicator metadata
                  const checklistScores: Record<string, string> = {};
                  const checklistIndicators: Array<{
                    id: string;
                    category: string;
                    sub_category: string | null;
                    intelligence_keys?: string[] | null;
                  }> = [];
                  if (selectedStudentId) {
                    const { data: sess } = await supabase
                      .from("student_checklist_sessions")
                      .select("id")
                      .eq("student_id", selectedStudentId)
                      .order("assessment_date", { ascending: false })
                      .limit(1)
                      .maybeSingle();
                    if (sess?.id) {
                      const { data: items } = await supabase
                        .from("student_checklist_items")
                        .select(
                          "indicator_id, score, indicator:assessment_indicators(id, category, sub_category, is_active, intelligence_keys)"
                        )
                        .eq("session_id", sess.id);
                      for (const it of items ?? []) {
                        if (it.score) checklistScores[it.indicator_id] = it.score;
                        const indObj = (
                          it as unknown as {
                            indicator?: {
                              id: string;
                              category: string;
                              sub_category: string | null;
                              is_active: boolean;
                              intelligence_keys?: string[] | null;
                            } | null;
                          }
                        ).indicator;
                        if (indObj && indObj.is_active !== false) {
                          checklistIndicators.push(indObj);
                        }
                      }
                    }
                  }

                  const scoreToNum = (s?: string | number): number | null => {
                    if (s === undefined || s === null) return null;
                    const v = String(s).trim().toLowerCase().replace(/_/g, " ");
                    if (!v) return null;
                    if (v === "5") return 5;
                    if (v === "4") return 4.5;
                    if (v === "3") return 3.5;
                    if (v === "2") return 2.5;
                    if (v === "1") return 1.5;
                    if (
                      v === "bsb" ||
                      v === "self initiated" ||
                      v === "daily practice" ||
                      v.includes("praktik") ||
                      v.includes("inisiatif") ||
                      v.includes("meneladani")
                    )
                      return 5;
                    if (v === "bsh" || v === "trying" || v.includes("membiasakan") || v === "mencoba")
                      return 4;
                    if (v === "willing to try" || v.includes("mau mencoba")) return 3.5;
                    if (v === "mb" || v === "following" || v.includes("memahami")) return 2.5;
                    if (v === "needs guidance" || v.includes("perlu bimbingan")) return 2;
                    if (
                      v === "bb" ||
                      v === "listening" ||
                      v.includes("mendengar") ||
                      v.includes("mengikuti") ||
                      v.includes("mengetahui")
                    )
                      return 1.5;
                    return null;
                  };

                  const allIndicators = [
                    ...(setupData?.indicators ?? []),
                    ...checklistIndicators.filter(
                      (ci) => !(setupData?.indicators ?? []).some((si) => si.id === ci.id)
                    ),
                  ];

                  const getMatchedIntelligences = (ind: {
                    category: string;
                    sub_category?: string | null;
                    intelligence_keys?: string[] | null;
                  }): string[] => {
                    if (Array.isArray(ind.intelligence_keys) && ind.intelligence_keys.length > 0) {
                      return ind.intelligence_keys;
                    }
                    const c = ind.category.toLowerCase();
                    const sub = (ind.sub_category ?? "").toLowerCase();
                    const matched: string[] = [];

                    if (
                      (c === "holistic" &&
                        (sub.includes("bahasa") ||
                          sub.includes("komunikasi") ||
                          sub.includes("membaca") ||
                          sub.includes("menulis"))) ||
                      (c === "islamic" &&
                        (sub.includes("arab") ||
                          sub.includes("inggris") ||
                          sub.includes("tahsin") ||
                          sub.includes("tahfizh") ||
                          sub.includes("tilawah") ||
                          sub.includes("doa") ||
                          sub.includes("hadits")))
                    ) {
                      matched.push("linguistic");
                    }
                    if (
                      c === "holistic" &&
                      (sub.includes("berhitung") ||
                        sub.includes("numerasi") ||
                        sub.includes("matematika") ||
                        sub.includes("penalaran") ||
                        sub.includes("kritis") ||
                        sub.includes("klasifikasi") ||
                        sub.includes("pemecahan") ||
                        sub.includes("waktu") ||
                        sub.includes("logika"))
                    ) {
                      matched.push("logical_mathematical");
                    }
                    if (
                      (c === "holistic" &&
                        (sub.includes("prakarya") ||
                          sub.includes("kreativitas") ||
                          sub.includes("klasifikasi"))) ||
                      (c === "habituation_checklist" && sub.includes("halus"))
                    ) {
                      matched.push("visual_spatial");
                    }
                    if (
                      (c === "habituation_checklist" &&
                        (sub.includes("kasar") || sub.includes("halus"))) ||
                      (c === "holistic" &&
                        (sub.includes("sensorial") || sub.includes("menulis")))
                    ) {
                      matched.push("kinesthetic");
                    }
                    if (
                      (c === "islamic" && sub.includes("adab")) ||
                      (c === "habituation_checklist" &&
                        (sub.includes("sosial") || sub.includes("emosional"))) ||
                      (c === "life_skill" && sub.includes("sosial")) ||
                      (c === "holistic" &&
                        (sub.includes("bahasa") || sub.includes("seni") || sub.includes("syair")))
                    ) {
                      matched.push("interpersonal");
                    }
                    if (
                      c === "life_skill" ||
                      (c === "islamic" &&
                        (sub.includes("akidah") ||
                          sub.includes("ibadah") ||
                          sub.includes("adab"))) ||
                      (c === "habituation_checklist" && sub.includes("kemandirian")) ||
                      (c === "holistic" &&
                        (sub.includes("prakarya") ||
                          sub.includes("pemecahan") ||
                          sub.includes("waktu")))
                    ) {
                      matched.push("intrapersonal");
                    }
                    if (
                      sub.includes("alam") ||
                      sub.includes("sains") ||
                      sub.includes("lingkungan") ||
                      sub.includes("natural") ||
                      (c === "holistic" &&
                        (sub.includes("penalaran") || sub.includes("prakarya")))
                    ) {
                      matched.push("naturalist");
                    }
                    if (
                      sub.includes("syair") ||
                      sub.includes("bait") ||
                      sub.includes("ritme") ||
                      sub.includes("ketukan") ||
                      sub.includes("suara") ||
                      sub.includes("bunyi") ||
                      sub.includes("seni")
                    ) {
                      matched.push("musical");
                    }

                    // Mandatory catch-all fallback so 100% of active filled indicators are counted
                    if (matched.length === 0) {
                      if (c === "islamic") return ["intrapersonal", "interpersonal"];
                      if (c === "life_skill") return ["intrapersonal"];
                      if (c === "habituation_checklist") return ["intrapersonal", "kinesthetic"];
                      return ["logical_mathematical", "linguistic"];
                    }
                    return matched;
                  };

                  let totalUsed = 0;
                  const avgFor = (
                    fallback: number,
                    keyOrMatcher: string | ((cat: string, sub: string) => boolean)
                  ) => {
                    const vals: number[] = [];
                    for (const ind of allIndicators) {
                      const rawScore = scores[ind.id]?.score || checklistScores[ind.id];
                      const num = scoreToNum(rawScore);
                      if (num === null) continue;
                      const isMatch =
                        typeof keyOrMatcher === "string"
                          ? getMatchedIntelligences(ind).includes(keyOrMatcher)
                          : keyOrMatcher(
                              ind.category.toLowerCase(),
                              (ind.sub_category ?? "").toLowerCase()
                            );
                      if (isMatch) {
                        vals.push(num);
                      }
                    }
                    if (vals.length === 0) return fallback ?? 3;
                    totalUsed += vals.length;
                    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
                    return Math.min(5, Math.max(1, Math.round(avg)));
                  };

                  const nextIntelligences = {
                    linguistic: avgFor(intelligences.linguistic, "linguistic"),
                    logical_mathematical: avgFor(
                      intelligences.logical_mathematical,
                      "logical_mathematical"
                    ),
                    visual_spatial: avgFor(intelligences.visual_spatial, "visual_spatial"),
                    kinesthetic: avgFor(intelligences.kinesthetic, "kinesthetic"),
                    musical: avgFor(intelligences.musical ?? 3, "musical"),
                    interpersonal: avgFor(intelligences.interpersonal, "interpersonal"),
                    intrapersonal: avgFor(intelligences.intrapersonal, "intrapersonal"),
                    naturalist: avgFor(intelligences.naturalist, "naturalist"),
                  };

                  const activeIds = new Set(allIndicators.map((i) => i.id));
                  const allScoreKeys = [
                    ...Object.keys(scores).filter((k) => Boolean(scores[k]?.score)),
                    ...Object.keys(checklistScores),
                  ];
                  const matchedIndicatorCount = allScoreKeys.filter((k) => activeIds.has(k)).length;

                  console.log("[Hitung Otomatis Kecerdasan Majemuk]", {
                    formScoresCount: Object.values(scores).filter((x) => Boolean(x?.score)).length,
                    checklistScoresCount: Object.keys(checklistScores).length,
                    activeIndicatorsCount: activeIds.size,
                    matchedIndicatorCount,
                    sampleFormEntry: Object.entries(scores).find(([, v]) => Boolean(v?.score)) ?? null,
                    sampleChecklistEntry: Object.entries(checklistScores)[0] ?? null,
                    totalUsed,
                    nextIntelligences,
                  });

                  setIntelligences(nextIntelligences);

                  toast({
                    title: "Skor Kecerdasan Majemuk Diperbarui",
                    description: `Skor dihitung dari ${totalUsed} indikator terisi.`,
                  });
                }}
                className="rounded-xl border-teal-200 text-teal-800 hover:bg-teal-50 text-xs shrink-0"
              >
                <Wand2 className="h-3.5 w-3.5 mr-1.5" />
                Hitung Otomatis dari Indikator
              </Button>
            </CardHeader>
            <CardContent className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-center">
              <div className="space-y-3.5">
                {MULTIPLE_INTELLIGENCES_META.map((m) => (
                  <div key={m.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800">
                        {m.id} / <span className="text-teal-700">{m.en}</span>
                      </span>
                      <Badge variant="outline" className="border-teal-200 text-teal-800">
                        {intelligences[m.key]} / 5
                      </Badge>
                    </div>
                    <Slider
                      min={1}
                      max={5}
                      step={1}
                      value={[intelligences[m.key] ?? 3]}
                      onValueChange={([val]) =>
                        setIntelligences((prev) => ({ ...prev, [m.key]: val }))
                      }
                    />
                    <p className="text-[11px] text-slate-500 leading-snug">{m.desc}</p>
                  </div>
                ))}
              </div>

              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart cx="50%" cy="50%" outerRadius="72%" data={radarData}>
                    <PolarGrid stroke="#CBD5E1" />
                    <PolarAngleAxis dataKey="subject" tick={{ fontSize: 11, fill: "#334155" }} />
                    <PolarRadiusAxis angle={30} domain={[0, 5]} tick={{ fontSize: 10 }} />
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
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 5: PRAYERS, HOPES & PORTFOLIO */}
        <TabsContent value="tab5" className="mt-4 space-y-5">
          {/* Narasi Kurikulum Merdeka */}
          <Card className="montessori-card">
            <CardContent className="p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Narasi Kurikulum Merdeka /{" "}
                    <span className="italic font-normal text-slate-600">
                      Merdeka Curriculum Narratives
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500">
                    Draf narasi otomatis dari nilai Bagian II–V. Silakan edit sebelum menyimpan.
                  </p>
                </div>
                <Button
                  type="button"
                  onClick={() => {
                    const hasExisting =
                      kmNarratives.agama.trim() ||
                      kmNarratives.jati_diri.trim() ||
                      kmNarratives.literasi_steam.trim() ||
                      kmNarratives.projek.trim();
                    if (
                      hasExisting &&
                      !window.confirm(
                        "Narasi sudah terisi. Timpa dengan draf narasi otomatis terbaru?"
                      )
                    ) {
                      return;
                    }
                    const generated = generateKurikulumMerdekaNarratives({
                      studentName:
                        selectedStudent?.nickname || selectedStudent?.full_name || "Ananda",
                      indicators: setupData?.indicators ?? [],
                      scores,
                    });
                    setKmNarratives(generated);
                  }}
                  className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs shrink-0"
                >
                  <Wand2 className="h-3.5 w-3.5 mr-1.5" />
                  Buat Draf Narasi Otomatis
                </Button>
              </div>

              <div className="grid grid-cols-1 gap-4">
                <div className="space-y-1.5">
                  <Label>1. Nilai Agama &amp; Budi Pekerti</Label>
                  <Textarea
                    rows={5}
                    value={kmNarratives.agama}
                    onChange={(e) =>
                      setKmNarratives((prev) => ({ ...prev, agama: e.target.value }))
                    }
                    placeholder="Narasi capaian Nilai Agama & Budi Pekerti..."
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>2. Jati Diri</Label>
                  <Textarea
                    rows={5}
                    value={kmNarratives.jati_diri}
                    onChange={(e) =>
                      setKmNarratives((prev) => ({ ...prev, jati_diri: e.target.value }))
                    }
                    placeholder="Narasi capaian Jati Diri..."
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>3. Dasar Literasi &amp; STEAM</Label>
                  <Textarea
                    rows={5}
                    value={kmNarratives.literasi_steam}
                    onChange={(e) =>
                      setKmNarratives((prev) => ({ ...prev, literasi_steam: e.target.value }))
                    }
                    placeholder="Narasi capaian Dasar Literasi & STEAM..."
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>4. Kegiatan Kokurikuler / Projek Penguatan Profil Lulusan</Label>
                  <Textarea
                    rows={4}
                    value={kmNarratives.projek}
                    onChange={(e) =>
                      setKmNarratives((prev) => ({ ...prev, projek: e.target.value }))
                    }
                    placeholder="Narasi kegiatan Projek Penguatan Profil Pelajar Pancasila (P5)..."
                    className="rounded-xl"
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="montessori-card">
            <CardContent className="p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Doa &amp; Harapan Guru /{" "}
                    <span className="italic font-normal text-slate-600">
                      Teacher&apos;s Prayers &amp; Hopes
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500">
                    Buat draf otomatis berdasarkan indikator ananda, lalu edit sesuai kebutuhan.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    const hasExisting = doaHarapanId.trim() || doaHarapanEn.trim();
                    if (
                      hasExisting &&
                      !window.confirm(
                        "Doa & harapan sudah terisi. Timpa dengan draf otomatis terbaru?"
                      )
                    ) {
                      return;
                    }
                    const generated = generateTeacherPrayersNarrative({
                      studentName:
                        selectedStudent?.nickname || selectedStudent?.full_name || "Ananda",
                      indicators: setupData?.indicators ?? [],
                      scores,
                    });
                    setDoaHarapanId(generated.id);
                    setDoaHarapanEn(generated.en);
                  }}
                  className="rounded-xl border-teal-200 text-teal-800 hover:bg-teal-50 text-xs shrink-0"
                >
                  <Wand2 className="h-3.5 w-3.5 mr-1.5" />
                  Buat Draf Doa &amp; Harapan
                </Button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Doa dan Harapan Guru (Indonesia)</Label>
                  <Textarea
                    rows={4}
                    value={doaHarapanId}
                    onChange={(e) => setDoaHarapanId(e.target.value)}
                    placeholder="Semoga ananda menjadi anak shalih/shalihah..."
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Teacher&apos;s Prayers &amp; Hopes (English)</Label>
                  <Textarea
                    rows={4}
                    value={doaHarapanEn}
                    onChange={(e) => setDoaHarapanEn(e.target.value)}
                    placeholder="May Allah bless their curiosity and noble character..."
                    className="rounded-xl"
                  />
                </div>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 bg-[#FAF8F3] space-y-1">
                <p className="text-xs font-bold text-slate-700">
                  Tanggapan Orang Tua / Parents&apos; Feedback (Read-Only)
                </p>
                <p className="text-sm text-slate-600">
                  {reportBundle?.report?.parent_feedback ||
                    "Belum ada tanggapan dari orang tua / No parent feedback yet."}
                </p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
        <div className="mt-6 rounded-2xl border border-teal-900/10 bg-white p-3 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-sm">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={activeTab === "tab1"}
            onClick={() => {
              const order = ["tab1", "tab2", "tab3", "tab4", "tab5"];
              const idx = order.indexOf(activeTab);
              if (idx > 0) {
                setActiveTab(order[idx - 1]);
                tabsContainerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
              }
            }}
            className="rounded-xl text-xs w-full sm:w-auto"
          >
            ← Sebelumnya
          </Button>
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {[
              { id: "tab1", label: "1. Identitas" },
              { id: "tab2", label: "2. Keislaman" },
              { id: "tab3", label: "3. Life Skill" },
              { id: "tab4", label: "4. Holistik" },
              { id: "tab5", label: "5. Doa & Harapan" },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setActiveTab(t.id);
                  tabsContainerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                }}
                className={cn(
                  "px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-colors",
                  activeTab === t.id
                    ? "bg-teal-600 text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-teal-50 hover:text-teal-800"
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={activeTab === "tab5"}
            onClick={() => {
              const order = ["tab1", "tab2", "tab3", "tab4", "tab5"];
              const idx = order.indexOf(activeTab);
              if (idx >= 0 && idx < order.length - 1) {
                setActiveTab(order[idx + 1]);
                tabsContainerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
              }
            }}
            className="rounded-xl text-xs w-full sm:w-auto"
          >
            Berikutnya →
          </Button>
        </div>
      </Tabs>
      </div>
      <AssessmentIndicatorEditorDialog
        open={indicatorEditorOpen}
        onOpenChange={(open) => {
          setIndicatorEditorOpen(open);
          if (!open) setEditingIndicator(null);
        }}
        category={indicatorEditorCategory}
        indicator={editingIndicator}
        subCategories={getSubCategories(indicatorEditorCategory)}
        defaultSubCategory={getSubCategories(indicatorEditorCategory)[0] ?? ""}
        showSubCategory
        onSaved={() =>
          Promise.all([
            queryClient.invalidateQueries({ queryKey: ["report-form-setup"] }),
            queryClient.invalidateQueries({ queryKey: ["assessment-indicators"] }),
            queryClient.invalidateQueries({ queryKey: ["official-report-bundle"] }),
          ]).then(() => undefined)
        }
      />

      <ManageIndicatorsDialog
        open={manageIndicatorsOpen}
        onOpenChange={setManageIndicatorsOpen}
      />

      <IndicatorDeleteDialog
        target={deleteTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        isDeleting={deleteIndicatorMutation.isPending}
        onConfirm={(target) => deleteIndicatorMutation.mutate(target)}
      />

      {/* Floating Action Bar */}
      {selectedStudentId && (
        <div className="fixed bottom-4 right-3 sm:bottom-5 sm:right-5 z-40 flex items-center gap-1.5 sm:gap-2 max-w-[calc(100vw-4.5rem)]">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              const cat: AssessmentIndicator["category"] =
                activeTab === "tab3"
                  ? "life_skill"
                  : activeTab === "tab4"
                  ? "holistic"
                  : "islamic";
              openIndicatorEditor(cat);
            }}
            className="rounded-full bg-white/95 backdrop-blur border-teal-600 text-teal-700 hover:bg-teal-50 shadow-xl px-3 h-10 text-xs sm:px-4 sm:h-11 sm:text-sm font-semibold"
          >
            <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4 mr-1" />
            <span className="sm:hidden">Indikator</span>
            <span className="hidden sm:inline">Tambah Indikator</span>
          </Button>
          <Button
            type="button"
            disabled={saveReportMutation.isPending || isReportFetching}
            onClick={() => saveReportMutation.mutate()}
            className="rounded-full bg-teal-600 hover:bg-teal-700 text-white shadow-xl px-3.5 h-10 text-xs sm:px-5 sm:h-11 sm:text-sm font-semibold"
          >
            {saveReportMutation.isPending ? (
              <Loader2 className="h-3.5 w-3.5 sm:h-4 sm:w-4 mr-1.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5 sm:h-4 sm:w-4 mr-1.5" />
            )}
            Simpan Rapor
          </Button>
        </div>
      )}
    </div>
  );
}
