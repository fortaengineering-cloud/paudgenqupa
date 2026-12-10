import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, CheckCheck, Edit2, History, Loader2, Plus, Save, SlidersHorizontal, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useTeacherScope } from "@/hooks/useTeacherScope";
import { useTeacherSelection } from "@/hooks/useTeacherSelection";
import { useToast } from "@/hooks/use-toast";
import { clearFormDraft, loadFormDraft, saveFormDraft } from "@/lib/formDraftCache";
import { AutoDraftNoteButton } from "@/components/assessment/AutoDraftNoteButton";
import { generatePedagogicalNoteDraft } from "@/lib/reportNoteGenerator";
import { cn, formatSalawat } from "@/lib/utils";
import { BilingualHeading } from "@/components/shared/BilingualHeading";
import AssessmentIndicatorEditorDialog from "@/components/assessment/AssessmentIndicatorEditorDialog";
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

  const {
    selectedTermId,
    setSelectedTermId,
    selectedClassId,
    setSelectedClassId,
    selectedStudentId,
    setSelectedStudentId,
  } = useTeacherSelection("all");
  const [sessionDate, setSessionDate] = useState<string>(
    new Date().toISOString().slice(0, 10)
  );
  const [followUpNotes, setFollowUpNotes] = useState<string>("");
  const [includeInReport, setIncludeInReport] = useState<boolean>(true);
  const [scores, setScores] = useState<Record<string, AssessmentScale>>({});
  const [itemNotes, setItemNotes] = useState<Record<string, string>>({});
  const [indicatorDialogOpen, setIndicatorDialogOpen] = useState(false);
  const [manageIndicatorsOpen, setManageIndicatorsOpen] = useState(false);
  const [editingIndicator, setEditingIndicator] = useState<AssessmentIndicator | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);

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
    setEditingIndicator(indicator ?? null);
    setIndicatorDialogOpen(true);
  };

  const reorderIndicatorMutation = useMutation({
    mutationFn: async ({
      subCategory,
      fromIndex,
      toIndex,
    }: {
      subCategory: string;
      fromIndex: number;
      toIndex: number;
    }) => {
      const catItems = setupData?.indicators ?? [];
      const reordered = computeReorderedCategoryIndicators(
        catItems,
        subCategory,
        fromIndex,
        toIndex
      );
      await persistIndicatorOrder(catItems, reordered);
      return reordered;
    },
    onMutate: async ({ subCategory, fromIndex, toIndex }) => {
      await queryClient.cancelQueries({ queryKey: ["checklist-setup"] });
      const prevEntries = queryClient.getQueriesData<typeof setupData>({
        queryKey: ["checklist-setup"],
      });
      queryClient.setQueriesData<typeof setupData>(
        { queryKey: ["checklist-setup"] },
        (prev) => {
          if (!prev?.indicators) return prev;
          const reordered = computeReorderedCategoryIndicators(
            prev.indicators,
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
        clearFormDraft(`draft_checklist_${selectedStudentId}_${selectedTermId || "default"}`);
      }
      queryClient.invalidateQueries({ queryKey: ["checklist-setup"] });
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
      subCategory,
      toIndex,
    }: {
      subCategory: string;
      toIndex: number;
    }) => {
      const catItems = setupData?.indicators ?? [];
      const reordered = computeReorderedSubCategories(catItems, subCategory, toIndex);
      await persistIndicatorOrder(catItems, reordered);
      return reordered;
    },
    onMutate: async ({ subCategory, toIndex }) => {
      await queryClient.cancelQueries({ queryKey: ["checklist-setup"] });
      const prevEntries = queryClient.getQueriesData<typeof setupData>({
        queryKey: ["checklist-setup"],
      });
      queryClient.setQueriesData<typeof setupData>(
        { queryKey: ["checklist-setup"] },
        (prev) => {
          if (!prev?.indicators) return prev;
          const reordered = computeReorderedSubCategories(
            prev.indicators,
            subCategory,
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
        clearFormDraft(`draft_checklist_${selectedStudentId}_${selectedTermId || "default"}`);
      }
      queryClient.invalidateQueries({ queryKey: ["checklist-setup"] });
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
        { queryKey: ["checklist-setup"] },
        (prev) =>
          prev?.indicators
            ? { ...prev, indicators: prev.indicators.filter((i) => !idSet.has(i.id)) }
            : prev
      );
      queryClient.invalidateQueries({ queryKey: ["checklist-setup"] });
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

  const lastHydratedKeyRef = useRef<string>("");

  const { data: existingSession, isFetching: isSessionFetching } = useQuery({
    queryKey: ["checklist-session", selectedStudentId, sessionDate],
    enabled: Boolean(selectedStudentId && sessionDate),
    queryFn: async () => {
      const { data: sessions, error: sessionsErr } = await supabase
        .from("student_checklist_sessions")
        .select("*")
        .eq("student_id", selectedStudentId)
        .order("assessment_date", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(15);
      if (sessionsErr) throw sessionsErr;
      if (!sessions || sessions.length === 0) return null;

      const sessionIds = sessions.map((s) => s.id);
      const { data: allItems, error: itemsErr } = await supabase
        .from("student_checklist_items")
        .select("*")
        .in("session_id", sessionIds);
      if (itemsErr) throw itemsErr;

      const itemsBySession = new Map<string, typeof allItems>();
      for (const item of allItems ?? []) {
        const list = itemsBySession.get(item.session_id) ?? [];
        list.push(item);
        itemsBySession.set(item.session_id, list);
      }

      const dateMatches = sessions.filter((s) => s.assessment_date === sessionDate);
      const dateMatchWithItems = dateMatches.find(
        (s) => (itemsBySession.get(s.id)?.length ?? 0) > 0
      );
      const latestWithItems = sessions.find(
        (s) => (itemsBySession.get(s.id)?.length ?? 0) > 0
      );
      const targetSession =
        dateMatchWithItems ?? latestWithItems ?? dateMatches[0] ?? sessions[0];

      return {
        session: targetSession as StudentChecklistSession,
        items: itemsBySession.get(targetSession.id) ?? [],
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
    if (!selectedStudentId || isSessionFetching || existingSession === undefined) return;
    const hydrateKey = `${selectedStudentId}::${sessionDate}::${
      existingSession?.session.id ?? "new"
    }::${existingSession?.items.length ?? 0}`;
    if (lastHydratedKeyRef.current === hydrateKey) return;
    lastHydratedKeyRef.current = hydrateKey;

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
      const draftKey = selectedStudentId
        ? `draft_checklist_${selectedStudentId}_${selectedTermId || "default"}`
        : "";
      const draft = draftKey
        ? loadFormDraft<{
            scores?: Record<string, AssessmentScale>;
            itemNotes?: Record<string, string>;
            followUpNotes?: string;
          }>(draftKey)
        : null;
      if (draft?.data) {
        setScores({ ...scoreMap, ...(draft.data.scores ?? {}) });
        setItemNotes({ ...noteMap, ...(draft.data.itemNotes ?? {}) });
        if (draft.data.followUpNotes !== undefined) {
          setFollowUpNotes(draft.data.followUpNotes);
        }
      } else {
        setScores(scoreMap);
        setItemNotes(noteMap);
      }
    } else {
      const draftKey = selectedStudentId
        ? `draft_checklist_${selectedStudentId}_${selectedTermId || "default"}`
        : "";
      const draft = draftKey
        ? loadFormDraft<{
            scores?: Record<string, AssessmentScale>;
            itemNotes?: Record<string, string>;
            followUpNotes?: string;
          }>(draftKey)
        : null;
      if (draft?.data) {
        setScores(draft.data.scores ?? {});
        setItemNotes(draft.data.itemNotes ?? {});
        setFollowUpNotes(draft.data.followUpNotes ?? "");
      } else {
        setScores({});
        setItemNotes({});
        setFollowUpNotes("");
      }
      setIncludeInReport(true);
    }
  }, [existingSession, isSessionFetching, selectedStudentId, selectedTermId, sessionDate]);

  useEffect(() => {
    if (!selectedStudentId || isSessionFetching || !lastHydratedKeyRef.current) return;
    if (
      Object.keys(scores).length === 0 &&
      Object.keys(itemNotes).length === 0 &&
      !followUpNotes.trim()
    ) {
      return;
    }
    const draftKey = `draft_checklist_${selectedStudentId}_${selectedTermId || "default"}`;
    saveFormDraft(draftKey, { scores, itemNotes, followUpNotes });
  }, [scores, itemNotes, followUpNotes, selectedStudentId, selectedTermId]);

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
      if (selectedStudentId) {
        clearFormDraft(`draft_checklist_${selectedStudentId}_${selectedTermId || "default"}`);
      }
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
              (() => {
                const groups = new Map<string, AssessmentIndicator[]>();
                for (const item of setupData?.indicators ?? []) {
                  const key = item.sub_category || "Umum";
                  const arr = groups.get(key) ?? [];
                  arr.push(item);
                  groups.set(key, arr);
                }
                const groupEntries = Array.from(groups.entries());
                let globalIdx = 0;
                return groupEntries.map(([subCat, subItems], subIdx) => (
                  <div key={subCat} className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-teal-800 bg-teal-50 px-3 py-1.5 rounded-lg inline-block">
                        {subCat.replace(/_/g, " ")}
                      </h3>
                      <SubCategoryReorderControls
                        index={subIdx}
                        total={groupEntries.length}
                        disabled={reorderSubCategoryMutation.isPending}
                        onMove={(toIndex) =>
                          reorderSubCategoryMutation.mutate({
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
                            ids: subItems.map((i) => i.id),
                          })
                        }
                        className="h-7 w-7 text-slate-400 hover:text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                    <div className="space-y-3">
                      {subItems.map((ind) => {
                        const idx = globalIdx++;
                        return (
                <div
                  key={ind.id}
                  className="p-4 rounded-xl border border-slate-200/80 bg-[#FAF8F3] space-y-2.5"
                >
                  <div className="flex flex-col gap-3">
                    <div className="w-full break-words">
                      <p className="text-sm font-semibold text-slate-900">
                        {idx + 1}. {formatSalawat(ind.title_id)}
                      </p>
                      <p className="text-xs text-teal-700 font-medium italic">
                        {formatSalawat(ind.title_en)}
                      </p>
                    </div>
                    <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-1.5 w-full sm:w-auto">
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
                              "min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold border transition-all",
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

                  <div className="pt-2 border-t border-slate-200/70 flex items-center justify-end gap-1">
                    {(() => {
                      const subKey = ind.sub_category || "Umum";
                      const subItems = (setupData?.indicators ?? []).filter(
                        (x) => (x.sub_category || "Umum") === subKey
                      );
                      const subIdx = subItems.findIndex((x) => x.id === ind.id);
                      return (
                        <IndicatorReorderControls
                          index={subIdx}
                          total={subItems.length}
                          disabled={reorderIndicatorMutation.isPending}
                          onMove={(toIndex) =>
                            reorderIndicatorMutation.mutate({
                              subCategory: subKey,
                              fromIndex: subIdx,
                              toIndex,
                            })
                          }
                        />
                      );
                    })()}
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
                ));
              })()
            )}

            {/* Bottom Section */}
            <div className="pt-4 border-t border-slate-200/70 space-y-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label className="text-xs font-semibold text-slate-700">
                    Catatan Tindak Lanjut / Follow-up Notes
                  </Label>
                  <AutoDraftNoteButton
                    currentValue={followUpNotes}
                    onGenerate={() => {
                      const studentName =
                        (setupData?.students ?? []).find((s) => s.id === selectedStudentId)
                          ?.full_name || "Ananda";
                      return generatePedagogicalNoteDraft({
                        studentName,
                        aspect: "habituation_checklist",
                        indicators: (setupData?.indicators ?? []).map((ind) => ({
                          title_id: ind.title_id,
                          sub_category: ind.sub_category,
                          score: scores[ind.id] ?? null,
                        })),
                      });
                    }}
                    onApply={setFollowUpNotes}
                  />
                </div>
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
                  disabled={saveMutation.isPending || isSessionFetching || !selectedStudentId}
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

      <AssessmentIndicatorEditorDialog
        open={indicatorDialogOpen}
        onOpenChange={(open) => {
          setIndicatorDialogOpen(open);
          if (!open) setEditingIndicator(null);
        }}
        category="habituation_checklist"
        indicator={editingIndicator}
        defaultSubCategory="Pembiasaan"
        onSaved={() =>
          Promise.all([
            queryClient.invalidateQueries({ queryKey: ["checklist-setup"] }),
            queryClient.invalidateQueries({ queryKey: ["assessment-indicators"] }),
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
            onClick={() => openIndicatorEditor()}
            className="rounded-full bg-white/95 backdrop-blur border-teal-600 text-teal-700 hover:bg-teal-50 shadow-xl px-3 h-10 text-xs sm:px-4 sm:h-11 sm:text-sm font-semibold"
          >
            <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4 mr-1" />
            <span className="sm:hidden">Indikator</span>
            <span className="hidden sm:inline">Tambah Indikator</span>
          </Button>
          <Button
            type="button"
            disabled={saveMutation.isPending}
            onClick={() => saveMutation.mutate()}
            className="rounded-full bg-teal-600 hover:bg-teal-700 text-white shadow-xl px-3.5 h-10 text-xs sm:px-5 sm:h-11 sm:text-sm font-semibold"
          >
            {saveMutation.isPending ? (
              <Loader2 className="h-3.5 w-3.5 sm:h-4 sm:w-4 mr-1.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5 sm:h-4 sm:w-4 mr-1.5" />
            )}
            Simpan Ceklis
          </Button>
        </div>
      )}
    </div>
  );
}
