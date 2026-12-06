import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, CheckCheck, Edit2, History, Loader2, Plus, Save, Languages } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useTeacherScope } from "@/hooks/useTeacherScope";
import { useToast } from "@/hooks/use-toast";
import { cn, formatSalawat } from "@/lib/utils";
import { BilingualHeading } from "@/components/shared/BilingualHeading";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  ASSESSMENT_SCALE_META,
  type AssessmentIndicator,
  type AssessmentScale,
  type ReportTerm,
  type SchoolClass,
  type Student,
  type StudentChecklistSession,
} from "@/types/database";

const SCALES: AssessmentScale[] = ["BB", "MB", "BSH", "BSB"];

export default function TeacherChecklistPage() {
  const { profile } = useAuth();
  const { isRestrictedTeacher, filterClasses, filterStudents } = useTeacherScope();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [selectedTermId, setSelectedTermId] = useState<string>("");
  const [selectedClassId, setSelectedClassId] = useState<string>("all");
  const [selectedStudentId, setSelectedStudentId] = useState<string>("");
  const [sessionDate, setSessionDate] = useState<string>(
    new Date().toISOString().slice(0, 10)
  );
  const [followUpNotes, setFollowUpNotes] = useState<string>("");
  const [includeInReport, setIncludeInReport] = useState<boolean>(true);
  const [scores, setScores] = useState<Record<string, AssessmentScale>>({});
  const [itemNotes, setItemNotes] = useState<Record<string, string>>({});
  const [indicatorDialogOpen, setIndicatorDialogOpen] = useState(false);
  const [editingIndicator, setEditingIndicator] = useState<AssessmentIndicator | null>(null);
  const [indicatorTitleId, setIndicatorTitleId] = useState("");
  const [indicatorTitleEn, setIndicatorTitleEn] = useState("");
  const [indicatorActive, setIndicatorActive] = useState(true);
  const [translationRequested, setTranslationRequested] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [translationError, setTranslationError] = useState("");
  const translationRequestRef = useRef(0);

  const { data: setupData } = useQuery({
    queryKey: ["checklist-setup"],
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
            .eq("category", "habituation_checklist")
            .eq("is_active", true)
            .order("sort_order", { ascending: true }),
        ]);
      if (indicatorsRes.error) throw indicatorsRes.error;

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

  const openIndicatorEditor = (indicator?: AssessmentIndicator) => {
    translationRequestRef.current += 1;
    setEditingIndicator(indicator ?? null);
    setIndicatorTitleId(indicator?.title_id ?? "");
    setIndicatorTitleEn(indicator?.title_en ?? "");
    setIndicatorActive(indicator?.is_active ?? true);
    setTranslationRequested(false);
    setTranslationError("");
    setIndicatorDialogOpen(true);
  };

  const translateIndicator = useCallback(async (text: string) => {
    if (!text.trim()) return;
    const requestId = ++translationRequestRef.current;
    setIsTranslating(true);
    setTranslationError("");
    try {
      const { data, error } = await supabase.functions.invoke("translate-indicator", {
        body: { text: text.trim() },
      });
      if (error) throw error;
      if (typeof data?.translation !== "string" || !data.translation.trim()) {
        throw new Error("Terjemahan tidak tersedia. Silakan coba lagi.");
      }
      if (requestId === translationRequestRef.current) {
        setIndicatorTitleEn(data.translation.trim());
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Terjemahan gagal.";
      if (requestId === translationRequestRef.current) setTranslationError(message);
    } finally {
      if (requestId === translationRequestRef.current) setIsTranslating(false);
    }
  }, []);

  useEffect(() => {
    if (!translationRequested || !indicatorTitleId.trim()) return;
    const timer = window.setTimeout(() => {
      void translateIndicator(indicatorTitleId);
      setTranslationRequested(false);
    }, 600);
    return () => window.clearTimeout(timer);
  }, [indicatorTitleId, translationRequested, translateIndicator]);

  const indicatorMutation = useMutation({
    mutationFn: async () => {
      const title_id = indicatorTitleId.trim();
      const title_en = indicatorTitleEn.trim();
      if (!title_id || !title_en) {
        throw new Error("Indikator Bahasa Indonesia dan Bahasa Inggris wajib diisi.");
      }

      if (editingIndicator) {
        const { error } = await supabase
          .from("assessment_indicators")
          .update({ title_id, title_en, is_active: indicatorActive })
          .eq("id", editingIndicator.id);
        if (error) throw error;
      } else {
        const { data: lastSorted, error: sortError } = await supabase
          .from("assessment_indicators")
          .select("sort_order")
          .eq("category", "habituation_checklist")
          .order("sort_order", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (sortError) throw sortError;
        const nextSortOrder = (lastSorted?.sort_order ?? 0) + 1;
        const { error } = await supabase.from("assessment_indicators").insert({
          category: "habituation_checklist",
          sub_category: "Pembiasaan",
          title_id,
          title_en,
          sort_order: nextSortOrder,
          is_active: indicatorActive,
        });
        if (error) throw error;
      }
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["checklist-setup"] }),
        queryClient.invalidateQueries({ queryKey: ["assessment-indicators"] }),
      ]);
      setIndicatorDialogOpen(false);
      toast({
        title: "Tersimpan / Saved",
        description: "Indikator berhasil disimpan.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Gagal menyimpan / Save failed",
        description: error.message,
        variant: "destructive",
      });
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

  const { data: existingSession } = useQuery({
    queryKey: ["checklist-session", selectedStudentId, sessionDate],
    enabled: Boolean(selectedStudentId && sessionDate),
    queryFn: async () => {
      const { data: session } = await supabase
        .from("student_checklist_sessions")
        .select("*")
        .eq("student_id", selectedStudentId)
        .eq("assessment_date", sessionDate)
        .maybeSingle();

      if (!session) return null;
      const { data: items } = await supabase
        .from("student_checklist_items")
        .select("*")
        .eq("session_id", session.id);

      return {
        session: session as StudentChecklistSession,
        items: items ?? [],
      };
    },
  });

  const { data: sessionHistory = [] } = useQuery({
    queryKey: ["checklist-history", selectedStudentId],
    enabled: Boolean(selectedStudentId),
    queryFn: async () => {
      const { data } = await supabase
        .from("student_checklist_sessions")
        .select("*")
        .eq("student_id", selectedStudentId)
        .order("assessment_date", { ascending: false })
        .limit(12);
      return (data ?? []) as StudentChecklistSession[];
    },
  });

  useEffect(() => {
    if (existingSession) {
      setFollowUpNotes(existingSession.session.follow_up_notes ?? "");
      setIncludeInReport(existingSession.session.include_in_report ?? true);
      const scoreMap: Record<string, AssessmentScale> = {};
      const noteMap: Record<string, string> = {};
      for (const item of existingSession.items) {
        if (item.indicator_id) {
          scoreMap[item.indicator_id] = item.score as AssessmentScale;
          if (item.note) noteMap[item.indicator_id] = item.note;
        }
      }
      setScores(scoreMap);
      setItemNotes(noteMap);
    } else {
      setScores({});
      setItemNotes({});
      setFollowUpNotes("");
      setIncludeInReport(true);
    }
  }, [existingSession]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!selectedStudentId) {
        throw new Error("Pilih siswa terlebih dahulu / Select a student.");
      }
      const indicators = setupData?.indicators ?? [];
      if (indicators.length === 0) {
        throw new Error("Belum ada indikator ceklis aktif / No active checklist indicators.");
      }

      let sessionId = existingSession?.session.id;

      const sessionPayload = {
        student_id: selectedStudentId,
        term_id: selectedTermId || null,
        assessment_date: sessionDate,
        follow_up_notes: followUpNotes.trim() || null,
        include_in_report: includeInReport,
        teacher_id: profile?.id ?? null,
      };

      if (sessionId) {
        const { error } = await supabase
          .from("student_checklist_sessions")
          .update(sessionPayload)
          .eq("id", sessionId);
        if (error) throw error;
      } else {
        const { data: created, error } = await supabase
          .from("student_checklist_sessions")
          .insert(sessionPayload)
          .select("id")
          .single();
        if (error) throw error;
        sessionId = created.id;
      }

      const itemsToInsert = indicators
        .filter((ind) => scores[ind.id])
        .map((ind) => ({
          session_id: sessionId!,
          indicator_id: ind.id,
          score: scores[ind.id],
          note: itemNotes[ind.id]?.trim() || null,
        }));

      if (sessionId && indicators.length > 0) {
        const { error } = await supabase
          .from("student_checklist_items")
          .delete()
          .eq("session_id", sessionId)
          .in("indicator_id", indicators.map((indicator) => indicator.id));
        if (error) throw error;
      }

      if (itemsToInsert.length > 0) {
        const { error } = await supabase
          .from("student_checklist_items")
          .insert(itemsToInsert);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["checklist-session", selectedStudentId, sessionDate],
      });
      queryClient.invalidateQueries({
        queryKey: ["checklist-history", selectedStudentId],
      });
      toast({
        title: "Ceklis Tersimpan / Checklist Saved",
        description: "Data ceklis asesmen berhasil disimpan.",
      });
    },
    onError: (e: Error) => {
      toast({
        title: "Gagal Menyimpan / Save Failed",
        description: e.message,
        variant: "destructive",
      });
    },
  });

  const applyAll = (scale: AssessmentScale) => {
    const next: Record<string, AssessmentScale> = {};
    for (const ind of setupData?.indicators ?? []) {
      next[ind.id] = scale;
    }
    setScores(next);
  };

  return (
    <div className="space-y-6">
      <BilingualHeading
        idText="Ceklis Asesmen Pembiasaan"
        enText="Habituation Development Checklist"
        subtitleId="Penilaian pembiasaan berkala dengan skala BB, MB, BSH, dan BSB"
        subtitleEn="Periodic habituation checklist with inline observation notes"
      />

      {/* Top Selection Bar */}
      <Card className="montessori-card">
        <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="space-y-1.5">
            <Label className="text-xs">Semester / Term</Label>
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
                  <SelectItem value="all">Semua Kelas / All Classes</SelectItem>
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

          <div className="space-y-1.5">
            <Label className="text-xs">Tanggal Penilaian / Assessment Date</Label>
            <Input
              type="date"
              value={sessionDate}
              onChange={(e) => setSessionDate(e.target.value)}
              className="rounded-xl"
            />
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Main Checklist Card */}
        <Card className="montessori-card lg:col-span-3">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3">
            <CardTitle className="text-base font-bold text-slate-800">
              Indikator Pembiasaan / Habituation Indicators ({setupData?.indicators.length ?? 0})
            </CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => applyAll("BSH")}
                className="rounded-xl border-teal-200 text-teal-800 hover:bg-teal-50 w-fit"
              >
                <CheckCheck className="h-4 w-4 mr-1.5" />
                Set Semua BSH / Set All BSH
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => openIndicatorEditor()}
                className="rounded-xl border-teal-200 text-teal-800 hover:bg-teal-50 w-fit"
              >
                <Plus className="h-4 w-4 mr-1.5" />
                Tambah Indikator
              </Button>
            </div>
          </CardHeader>

          <CardContent className="space-y-3">
            {(setupData?.indicators ?? []).length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">
                Belum ada indikator kategori{" "}
                <code className="bg-slate-100 px-1.5 py-0.5 rounded">habituation_checklist</code>.
                Tambahkan di Admin → Kurikulum.
              </p>
            ) : (
              (setupData?.indicators ?? []).map((ind, idx) => (
                <div
                  key={ind.id}
                  className="p-4 rounded-xl border border-slate-200/80 bg-[#FAF8F3] space-y-2.5"
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900">
                        {idx + 1}. {formatSalawat(ind.title_id)}
                      </p>
                      <p className="text-xs text-teal-700 font-medium">{formatSalawat(ind.title_en)}</p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Edit ${ind.title_id}`}
                        title="Edit indikator"
                        onClick={() => openIndicatorEditor(ind)}
                        className="h-8 w-8 text-slate-500 hover:text-teal-700"
                      >
                        <Edit2 className="h-4 w-4" />
                      </Button>
                      {SCALES.map((scale) => {
                        const active = scores[ind.id] === scale;
                        const meta = ASSESSMENT_SCALE_META[scale];
                        return (
                          <button
                            key={scale}
                            type="button"
                            onClick={() =>
                              setScores((prev) => ({ ...prev, [ind.id]: scale }))
                            }
                            title={`${meta.id} / ${meta.en}`}
                            className={cn(
                              "px-3 py-1.5 rounded-xl text-xs font-bold border transition-all",
                              active
                                ? meta.activeClass
                                : "bg-white text-slate-600 border-slate-200 hover:border-teal-300"
                            )}
                          >
                            {scale}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <Input
                    value={itemNotes[ind.id] ?? ""}
                    onChange={(e) =>
                      setItemNotes((prev) => ({ ...prev, [ind.id]: e.target.value }))
                    }
                    placeholder="Catatan singkat indikator... / Inline observation note..."
                    className="rounded-xl bg-white text-xs h-8 border-slate-200"
                  />
                </div>
              ))
            )}

            {/* Bottom Section */}
            <div className="pt-4 border-t border-slate-200/70 space-y-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">
                  Catatan Tindak Lanjut / Follow-up Notes
                </Label>
                <Textarea
                  rows={3}
                  value={followUpNotes}
                  onChange={(e) => setFollowUpNotes(e.target.value)}
                  placeholder="Tuliskan rencana tindak lanjut guru & orang tua..."
                  className="rounded-xl bg-white"
                />
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-3.5 rounded-xl border border-teal-200/70 bg-teal-50/40">
                <div>
                  <p className="text-sm font-semibold text-slate-800">
                    Tampilkan di Rapor Akhir Semester
                  </p>
                  <p className="text-xs text-slate-500">
                    Include this checklist summary in the final semester report card
                  </p>
                </div>
                <Switch
                  checked={includeInReport}
                  onCheckedChange={setIncludeInReport}
                />
              </div>

              <div className="flex justify-end">
                <Button
                  type="button"
                  onClick={() => saveMutation.mutate()}
                  disabled={saveMutation.isPending || !selectedStudentId}
                  className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white px-6"
                >
                  {saveMutation.isPending ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4 mr-2" />
                  )}
                  Simpan Ceklis / Save Checklist
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* History Sidebar */}
        <Card className="montessori-card h-fit">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-bold text-slate-800 flex items-center gap-2">
              <History className="h-4 w-4 text-teal-700" />
              Riwayat Ceklis / History
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {sessionHistory.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                Belum ada riwayat ceklis untuk siswa ini.
              </p>
            ) : (
              sessionHistory.map((h) => {
                const isSelected = h.assessment_date === sessionDate;
                return (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => setSessionDate(h.assessment_date)}
                    className={cn(
                      "w-full text-left p-3 rounded-xl border transition-all flex items-center justify-between gap-2",
                      isSelected
                        ? "bg-teal-50 border-teal-400 text-teal-900"
                        : "bg-[#FAF8F3] border-slate-200/70 hover:border-teal-300 text-slate-700"
                    )}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <CalendarDays className="h-3.5 w-3.5 text-teal-600 shrink-0" />
                      <span className="text-xs font-semibold truncate">
                        {h.assessment_date}
                      </span>
                    </div>
                    {h.include_in_report && (
                      <Badge
                        variant="outline"
                        className="text-[10px] border-teal-200 bg-white text-teal-700 shrink-0"
                      >
                        Rapor
                      </Badge>
                    )}
                  </button>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={indicatorDialogOpen} onOpenChange={setIndicatorDialogOpen}>
        <DialogContent
          aria-describedby={undefined}
          className="max-w-xl rounded-2xl max-h-[90vh] overflow-y-auto"
        >
          <DialogHeader>
            <DialogTitle>
              {editingIndicator ? "Edit Indikator / Edit Indicator" : "Tambah Indikator / Add Indicator"}
            </DialogTitle>
          </DialogHeader>

          <form
            onSubmit={(event) => {
              event.preventDefault();
              indicatorMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="indicator-title-id">Indikator (Bahasa Indonesia) *</Label>
              <Textarea
                id="indicator-title-id"
                required
                rows={2}
                value={indicatorTitleId}
                onChange={(event) => {
                  translationRequestRef.current += 1;
                  setIndicatorTitleId(event.target.value);
                  setIndicatorTitleEn("");
                  setTranslationRequested(true);
                  setTranslationError("");
                }}
                className="rounded-xl"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label htmlFor="indicator-title-en">Terjemahan Bahasa Inggris (English) *</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!indicatorTitleId.trim() || isTranslating}
                    onClick={() => {
                      setTranslationRequested(false);
                      void translateIndicator(indicatorTitleId);
                    }}
                  className="rounded-lg"
                >
                  {isTranslating ? (
                    <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                  ) : (
                    <Languages className="h-4 w-4 mr-1.5" />
                  )}
                  Terjemahkan Otomatis
                </Button>
              </div>
              <Textarea
                id="indicator-title-en"
                required
                rows={2}
                value={indicatorTitleEn}
                onChange={(event) => {
                  translationRequestRef.current += 1;
                  setIsTranslating(false);
                  setTranslationRequested(false);
                  setIndicatorTitleEn(event.target.value);
                }}
                className="rounded-xl"
              />
              {translationError && (
                <p role="alert" className="text-xs text-red-600">{translationError}</p>
              )}
            </div>

            <div className="flex items-center justify-between rounded-xl border border-slate-200 p-3">
              <div>
                <Label htmlFor="indicator-active">Status Aktif / Active</Label>
                <p className="text-xs text-slate-500">
                  Nonaktifkan untuk menyembunyikan tanpa menghapus skor historis.
                </p>
              </div>
              <Switch
                id="indicator-active"
                checked={indicatorActive}
                onCheckedChange={setIndicatorActive}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIndicatorDialogOpen(false)}
                className="rounded-xl"
              >
                Batal
              </Button>
              <Button
                type="submit"
                disabled={
                  indicatorMutation.isPending || isTranslating || translationRequested
                }
                className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white"
              >
                {indicatorMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Simpan Perubahan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
