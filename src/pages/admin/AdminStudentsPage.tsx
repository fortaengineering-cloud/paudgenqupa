import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowRightLeft,
  Download,
  Edit2,
  Loader2,
  MessageCircle,
  Plus,
  Search,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { BilingualHeading } from "@/components/shared/BilingualHeading";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type {
  AcademicYear,
  Enrollment,
  Guardian,
  SchoolClass,
  Student,
  StudentGuardian,
  StudentStatus,
} from "@/types/database";

interface StudentMasterRow {
  id: string;
  nis: string;
  full_name: string;
  nickname: string | null;
  gender: string;
  birth_place: string | null;
  birth_date: string | null;
  address: string | null;
  status: StudentStatus;
  metadata?: Record<string, unknown>;
  enrollments: Array<{
    id: string;
    class_id: string;
    status: string;
    classes: { id: string; name: string; level: string | null } | null;
  }>;
  student_guardians: Array<{
    is_primary: boolean;
    guardians: {
      id: string;
      full_name: string;
      phone: string | null;
      relation: string;
    } | null;
  }>;
}

function formatGenderShort(gender: string): string {
  const g = gender.toLowerCase();
  if (g.startsWith("l") || g === "male") return "L";
  if (g.startsWith("p") || g === "female") return "P";
  return gender;
}

function toWaUrl(phone: string): string {
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0")) {
    digits = "62" + digits.slice(1);
  } else if (digits.startsWith("8")) {
    digits = "62" + digits;
  }
  return `https://wa.me/${digits}`;
}

export default function AdminStudentsPage() {
  const { toast } = useToast();

  const [students, setStudents] = useState<StudentMasterRow[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [activeYear, setActiveYear] = useState<AcademicYear | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<{ message: string; code?: string } | null>(null);
  const [savingStudent, setSavingStudent] = useState(false);
  const [movingClass, setMovingClass] = useState(false);

  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"active" | "all">("active");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [studentDialogOpen, setStudentDialogOpen] = useState(false);
  const [moveDialogOpen, setMoveDialogOpen] = useState(false);
  const [moveTargetIds, setMoveTargetIds] = useState<string[]>([]);
  const [targetClassId, setTargetClassId] = useState("");

  const [studentForm, setStudentForm] = useState({
    id: "",
    nis: "",
    full_name: "",
    nickname: "",
    gender: "Laki-laki",
    birth_place: "",
    birth_date: "",
    address: "",
    status: "active" as StudentStatus,
    class_id: "none",
    anakKe: "",
    jumlahSaudara: "",
    existingMeta: {} as Record<string, unknown>,
  });

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setFetchError(null);
    try {
      const [
        studentsRes,
        enrollmentsRes,
        classesRes,
        sgRes,
        guardiansRes,
        yearsRes,
      ] = await Promise.all([
        supabase.from("students").select("*").order("nis"),
        supabase.from("enrollments").select("*"),
        supabase.from("classes").select("*").order("name"),
        supabase.from("student_guardians").select("*"),
        supabase.from("guardians").select("*"),
        supabase.from("academic_years").select("*").eq("is_active", true).maybeSingle(),
      ]);

      const firstError =
        studentsRes.error ||
        enrollmentsRes.error ||
        classesRes.error ||
        sgRes.error ||
        guardiansRes.error ||
        yearsRes.error;

      if (firstError) {
        console.error("[AdminStudentsPage] Supabase error:", firstError);
        setFetchError({
          message: firstError.message,
          code: firstError.code,
        });
      }

      const rawStudents = (studentsRes.data ?? []) as Student[];
      const rawEnrollments = (enrollmentsRes.data ?? []) as Enrollment[];
      const rawClasses = (classesRes.data ?? []) as SchoolClass[];
      const rawSg = (sgRes.data ?? []) as StudentGuardian[];
      const rawGuardians = (guardiansRes.data ?? []) as Guardian[];

      const classMap = new Map(rawClasses.map((c) => [c.id, c]));
      const guardianMap = new Map(rawGuardians.map((g) => [g.id, g]));

      const enrollmentsByStudent = new Map<string, StudentMasterRow["enrollments"]>();
      for (const e of rawEnrollments) {
        const cls = classMap.get(e.class_id);
        const list = enrollmentsByStudent.get(e.student_id) ?? [];
        list.push({
          id: e.id,
          class_id: e.class_id,
          status: e.status,
          classes: cls ? { id: cls.id, name: cls.name, level: cls.level } : null,
        });
        enrollmentsByStudent.set(e.student_id, list);
      }

      const guardiansByStudent = new Map<string, StudentMasterRow["student_guardians"]>();
      for (const sg of rawSg) {
        const g = guardianMap.get(sg.guardian_id);
        const list = guardiansByStudent.get(sg.student_id) ?? [];
        list.push({
          is_primary: sg.is_primary,
          guardians: g
            ? { id: g.id, full_name: g.full_name, phone: g.phone, relation: g.relation }
            : null,
        });
        guardiansByStudent.set(sg.student_id, list);
      }

      const merged: StudentMasterRow[] = rawStudents.map((s) => ({
        id: s.id,
        nis: s.nis,
        full_name: s.full_name,
        nickname: s.nickname,
        gender: s.gender,
        birth_place: s.birth_place,
        birth_date: s.birth_date,
        address: s.address,
        status: s.status,
        metadata: s.metadata ?? {},
        enrollments: enrollmentsByStudent.get(s.id) ?? [],
        student_guardians: guardiansByStudent.get(s.id) ?? [],
      }));

      setStudents(merged);
      setClasses(rawClasses);
      setActiveYear((yearsRes.data ?? null) as AcademicYear | null);
    } catch (err: unknown) {
      console.error("[AdminStudentsPage] Unexpected error:", err);
      const msg = err instanceof Error ? err.message : "Gagal memuat data siswa.";
      setFetchError({ message: msg });
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeCount = useMemo(
    () => students.filter((s) => s.status === "active").length,
    [students]
  );

  const getActiveEnrollment = (s: StudentMasterRow) =>
    s.enrollments?.find((e) => e.status === "active") ?? s.enrollments?.[0] ?? null;

  const getPrimaryGuardian = (s: StudentMasterRow) => {
    const primary = s.student_guardians?.find((sg) => sg.is_primary)?.guardians;
    return primary ?? s.student_guardians?.[0]?.guardians ?? null;
  };

  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      if (statusFilter === "active" && s.status !== "active") return false;

      const enrollment = getActiveEnrollment(s);
      if (classFilter !== "all") {
        if (classFilter === "unassigned") {
          if (enrollment?.class_id) return false;
        } else if (
          enrollment?.class_id !== classFilter &&
          enrollment?.classes?.name !== classFilter
        ) {
          return false;
        }
      }

      if (search.trim()) {
        const q = search.toLowerCase();
        const guardian = getPrimaryGuardian(s);
        const matches =
          s.full_name.toLowerCase().includes(q) ||
          (s.nickname ?? "").toLowerCase().includes(q) ||
          s.nis.toLowerCase().includes(q) ||
          (guardian?.full_name ?? "").toLowerCase().includes(q) ||
          (guardian?.phone ?? "").toLowerCase().includes(q);
        if (!matches) return false;
      }

      return true;
    });
  }, [students, statusFilter, classFilter, search]);

  const activateStudentEnrollment = async (
    studentId: string,
    classId: string,
    academicYearId: string | null
  ) => {
    await supabase
      .from("enrollments")
      .update({ status: "inactive" })
      .eq("student_id", studentId)
      .eq("status", "active");

    let existingQuery = supabase
      .from("enrollments")
      .select("id")
      .eq("student_id", studentId)
      .eq("class_id", classId);

    if (academicYearId) {
      existingQuery = existingQuery.eq("academic_year_id", academicYearId);
    } else {
      existingQuery = existingQuery.is("academic_year_id", null);
    }

    const { data: existing, error: findErr } = await existingQuery.maybeSingle();
    if (findErr) throw findErr;

    if (existing?.id) {
      const { error: updateErr } = await supabase
        .from("enrollments")
        .update({ status: "active" })
        .eq("id", existing.id);
      if (updateErr) throw updateErr;
    } else {
      const { error: insertErr } = await supabase.from("enrollments").insert({
        student_id: studentId,
        class_id: classId,
        academic_year_id: academicYearId,
        status: "active",
      });
      if (insertErr) throw insertErr;
    }
  };

  const handleSaveStudent = async () => {
    setSavingStudent(true);
    try {
      const payload = {
        nis: studentForm.nis.trim(),
        full_name: studentForm.full_name.trim(),
        nickname: studentForm.nickname.trim() || null,
        gender: studentForm.gender,
        birth_place: studentForm.birth_place.trim() || null,
        birth_date: studentForm.birth_date || null,
        address: studentForm.address.trim() || null,
        status: studentForm.status,
        metadata: {
          ...(studentForm.existingMeta ?? {}),
          anakKe: studentForm.anakKe.trim(),
          jumlahSaudara: studentForm.jumlahSaudara.trim(),
        } as never,
      };

      let savedStudentId = studentForm.id;
      if (savedStudentId) {
        const { error } = await supabase
          .from("students")
          .update(payload)
          .eq("id", savedStudentId);
        if (error) throw error;
      } else {
        const { data: created, error } = await supabase
          .from("students")
          .insert(payload)
          .select("id")
          .single();
        if (error) throw error;
        savedStudentId = created.id;
      }

      if (studentForm.class_id !== "none" && savedStudentId) {
        await activateStudentEnrollment(
          savedStudentId,
          studentForm.class_id,
          activeYear?.id ?? null
        );
      }

      setStudentDialogOpen(false);
      toast({
        title: "Berhasil / Saved",
        description: "Data siswa berhasil disimpan.",
      });
      await loadData();
    } catch (err: unknown) {
      console.error("[AdminStudentsPage] Save student error:", err);
      const msg = err instanceof Error ? err.message : "Gagal menyimpan data siswa.";
      toast({
        title: "Gagal menyimpan / Save failed",
        description: msg,
        variant: "destructive",
      });
    } finally {
      setSavingStudent(false);
    }
  };

  const handleMoveClass = async () => {
    if (!targetClassId || moveTargetIds.length === 0) return;
    setMovingClass(true);
    try {
      for (const sid of moveTargetIds) {
        await activateStudentEnrollment(sid, targetClassId, activeYear?.id ?? null);
      }

      setMoveDialogOpen(false);
      setSelectedIds([]);
      setMoveTargetIds([]);
      toast({
        title: "Kelas Diperbarui / Class Updated",
        description: "Siswa berhasil dipindahkan ke kelas baru.",
      });
      await loadData();
    } catch (err: unknown) {
      console.error("[AdminStudentsPage] Move class error:", err);
      const msg = err instanceof Error ? err.message : "Gagal pindah kelas.";
      toast({
        title: "Gagal pindah kelas / Move failed",
        description: msg,
        variant: "destructive",
      });
    } finally {
      setMovingClass(false);
    }
  };

  const openCreateStudent = () => {
    setStudentForm({
      id: "",
      nis: "",
      full_name: "",
      nickname: "",
      gender: "Laki-laki",
      birth_place: "",
      birth_date: "",
      address: "",
      status: "active",
      class_id: "none",
      anakKe: "",
      jumlahSaudara: "",
      existingMeta: {},
    });
    setStudentDialogOpen(true);
  };

  const openEditStudent = (s: StudentMasterRow) => {
    const enrollment = getActiveEnrollment(s);
    const meta = (s.metadata ?? {}) as Record<string, unknown>;
    setStudentForm({
      id: s.id,
      nis: s.nis,
      full_name: s.full_name,
      nickname: s.nickname ?? "",
      gender: s.gender,
      birth_place: s.birth_place ?? "",
      birth_date: s.birth_date ?? "",
      address: s.address ?? "",
      status: s.status,
      class_id: enrollment?.class_id ?? "none",
      anakKe: meta.anakKe != null ? String(meta.anakKe) : "",
      jumlahSaudara: meta.jumlahSaudara != null ? String(meta.jumlahSaudara) : "",
      existingMeta: meta,
    });
    setStudentDialogOpen(true);
  };

  const openMoveDialog = (ids: string[]) => {
    setMoveTargetIds(ids);
    setTargetClassId(classes[0]?.id ?? "");
    setMoveDialogOpen(true);
  };

  const toggleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(filteredStudents.map((s) => s.id));
    } else {
      setSelectedIds([]);
    }
  };

  const toggleSelectOne = (id: string, checked: boolean) => {
    setSelectedIds((prev) =>
      checked ? [...prev, id] : prev.filter((item) => item !== id)
    );
  };

  const exportCsv = () => {
    const headers = [
      "No",
      "NIS",
      "Nama Lengkap",
      "Nama Panggilan",
      "JK",
      "Kelas",
      "Orang Tua",
      "No. WA",
      "Status",
    ];
    const rows = filteredStudents.map((s, idx) => {
      const enrollment = getActiveEnrollment(s);
      const guardian = getPrimaryGuardian(s);
      return [
        idx + 1,
        s.nis,
        s.full_name,
        s.nickname ?? "",
        formatGenderShort(s.gender),
        enrollment?.classes?.name ?? "",
        guardian?.full_name ?? "",
        guardian?.phone ?? "",
        s.status,
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(",");
    });

    const csv = "\uFEFF" + [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `data-siswa-tunas-genqupa-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <BilingualHeading
          idText="Data Siswa"
          enText="Students Master Data"
          subtitleId="Kelola data induk peserta didik, penempatan kelas, dan kontak wali"
          subtitleEn="Manage student records, class enrollments & guardian contacts"
        />

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            onClick={openCreateStudent}
            className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white"
          >
            <Plus className="h-4 w-4 mr-1.5" />
            Tambah Siswa
          </Button>
          <Button
            variant="outline"
            disabled={selectedIds.length === 0}
            onClick={() => openMoveDialog(selectedIds)}
            className="rounded-xl border-teal-200 bg-white text-teal-800"
          >
            <ArrowRightLeft className="h-4 w-4 mr-1.5" />
            Pindah Kelas {selectedIds.length > 0 ? `(${selectedIds.length})` : ""}
          </Button>
          <Button
            variant="outline"
            onClick={exportCsv}
            disabled={filteredStudents.length === 0}
            className="rounded-xl border-slate-200 bg-white text-slate-700"
          >
            <Download className="h-4 w-4 mr-1.5" />
            Export CSV
          </Button>
        </div>
      </div>

      {/* Error Banner */}
      {fetchError && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 flex items-start gap-3 text-sm">
          <AlertCircle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">
              Gagal memuat data siswa {fetchError.code ? `(Kode: ${fetchError.code})` : ""}
            </p>
            <p className="text-xs mt-0.5">{fetchError.message}</p>
          </div>
        </div>
      )}

      {/* Summary Bar */}
      <div className="px-4 py-2.5 rounded-xl bg-teal-50/80 border border-teal-200/80 text-xs sm:text-sm font-semibold text-teal-900 flex flex-wrap items-center gap-3">
        <span>Jumlah Siswa Aktif: {activeCount}</span>
        <span className="text-teal-400">|</span>
        <span>Total Terfilter: {filteredStudents.length}</span>
      </div>

      {/* Filters */}
      <Card className="montessori-card">
        <CardContent className="p-4 grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama siswa, NIS, atau orang tua..."
              className="pl-9 rounded-xl bg-white"
            />
          </div>

          <Select value={classFilter} onValueChange={setClassFilter}>
            <SelectTrigger className="rounded-xl bg-white">
              <SelectValue placeholder="Semua Kelas" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua Kelas</SelectItem>
              {classes.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
              <SelectItem value="unassigned">Belum Ada Kelas</SelectItem>
            </SelectContent>
          </Select>

          <Select
            value={statusFilter}
            onValueChange={(v) => setStatusFilter(v as "active" | "all")}
          >
            <SelectTrigger className="rounded-xl bg-white">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="active">Siswa Aktif</SelectItem>
              <SelectItem value="all">Semua Status</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {/* Master Table */}
      <Card className="montessori-card overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-teal-50/70 hover:bg-teal-50/70">
                <TableHead className="w-10">
                  <Checkbox
                    checked={
                      filteredStudents.length > 0 &&
                      selectedIds.length === filteredStudents.length
                    }
                    onCheckedChange={(c) => toggleSelectAll(Boolean(c))}
                    aria-label="Select all"
                  />
                </TableHead>
                <TableHead className="w-12 font-bold text-teal-900">No</TableHead>
                <TableHead className="font-bold text-teal-900">NIS</TableHead>
                <TableHead className="font-bold text-teal-900">Nama Lengkap</TableHead>
                <TableHead className="font-bold text-teal-900">Nama Panggilan</TableHead>
                <TableHead className="font-bold text-teal-900 text-center">JK</TableHead>
                <TableHead className="font-bold text-teal-900">Kelas</TableHead>
                <TableHead className="font-bold text-teal-900">Orang Tua</TableHead>
                <TableHead className="font-bold text-teal-900">No. WA</TableHead>
                <TableHead className="font-bold text-teal-900 text-right">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={10} className="text-center py-10 text-slate-500">
                    Memuat data siswa... / Loading students...
                  </TableCell>
                </TableRow>
              ) : filteredStudents.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="text-center py-10 text-slate-500">
                    Tidak ada data siswa yang sesuai / No matching students found.
                  </TableCell>
                </TableRow>
              ) : (
                filteredStudents.map((s, idx) => {
                  const enrollment = getActiveEnrollment(s);
                  const guardian = getPrimaryGuardian(s);
                  const checked = selectedIds.includes(s.id);

                  return (
                    <TableRow key={s.id} className="hover:bg-[#FAF8F3]">
                      <TableCell>
                        <Checkbox
                          checked={checked}
                          onCheckedChange={(c) => toggleSelectOne(s.id, Boolean(c))}
                          aria-label={`Select ${s.full_name}`}
                        />
                      </TableCell>
                      <TableCell className="text-xs text-slate-500">{idx + 1}</TableCell>
                      <TableCell className="font-mono text-xs font-semibold text-slate-700">
                        {s.nis}
                      </TableCell>
                      <TableCell className="font-semibold text-slate-900 text-sm">
                        {s.full_name}
                      </TableCell>
                      <TableCell className="text-xs text-slate-600">
                        {s.nickname || "—"}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge
                          variant="outline"
                          className="text-[11px] border-slate-200 bg-white"
                        >
                          {formatGenderShort(s.gender)}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {enrollment?.classes?.name ? (
                          <Badge className="bg-teal-50 text-teal-800 border border-teal-200 hover:bg-teal-50 text-[11px]">
                            {enrollment.classes.name}
                          </Badge>
                        ) : (
                          <span className="text-xs text-slate-400">Belum Ada</span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-slate-700">
                        {guardian?.full_name || "—"}
                      </TableCell>
                      <TableCell>
                        {guardian?.phone ? (
                          <a
                            href={toWaUrl(guardian.phone)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-green-700 hover:text-green-800 hover:underline"
                          >
                            <MessageCircle className="h-3.5 w-3.5 text-green-600 shrink-0" />
                            <span>{guardian.phone}</span>
                          </a>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openEditStudent(s)}
                            className="h-8 px-2 rounded-lg text-slate-600 hover:text-teal-700 hover:bg-teal-50"
                            title="Edit Siswa"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openMoveDialog([s.id])}
                            className="h-8 px-2 rounded-lg text-slate-600 hover:text-teal-700 hover:bg-teal-50"
                            title="Pindah Kelas"
                          >
                            <ArrowRightLeft className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </Card>

      {/* Add/Edit Student Dialog */}
      <Dialog open={studentDialogOpen} onOpenChange={setStudentDialogOpen}>
        <DialogContent className="rounded-2xl max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {studentForm.id ? "Edit Data Siswa / Edit Student" : "Tambah Siswa / Add Student"}
            </DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSaveStudent();
            }}
            className="space-y-3"
          >
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>NIS *</Label>
                <Input
                  value={studentForm.nis}
                  onChange={(e) => setStudentForm((f) => ({ ...f, nis: e.target.value }))}
                  required
                  className="rounded-xl"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Status</Label>
                <Select
                  value={studentForm.status}
                  onValueChange={(v) =>
                    setStudentForm((f) => ({ ...f, status: v as StudentStatus }))
                  }
                >
                  <SelectTrigger className="rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Aktif (active)</SelectItem>
                    <SelectItem value="inactive">Nonaktif (inactive)</SelectItem>
                    <SelectItem value="graduated">Lulus (graduated)</SelectItem>
                    <SelectItem value="transferred">Pindah (transferred)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Nama Lengkap *</Label>
                <Input
                  value={studentForm.full_name}
                  onChange={(e) =>
                    setStudentForm((f) => ({ ...f, full_name: e.target.value }))
                  }
                  required
                  className="rounded-xl"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Nama Panggilan</Label>
                <Input
                  value={studentForm.nickname}
                  onChange={(e) =>
                    setStudentForm((f) => ({ ...f, nickname: e.target.value }))
                  }
                  className="rounded-xl"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Jenis Kelamin / Gender</Label>
                <Select
                  value={studentForm.gender}
                  onValueChange={(v) => setStudentForm((f) => ({ ...f, gender: v }))}
                >
                  <SelectTrigger className="rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Laki-laki">Laki-laki (L)</SelectItem>
                    <SelectItem value="Perempuan">Perempuan (P)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Kelas / Class</Label>
                <Select
                  value={studentForm.class_id}
                  onValueChange={(v) => setStudentForm((f) => ({ ...f, class_id: v }))}
                >
                  <SelectTrigger className="rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">— Belum Ada Kelas —</SelectItem>
                    {classes.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Tempat Lahir</Label>
                <Input
                  value={studentForm.birth_place}
                  onChange={(e) =>
                    setStudentForm((f) => ({ ...f, birth_place: e.target.value }))
                  }
                  className="rounded-xl"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Tanggal Lahir</Label>
                <Input
                  type="date"
                  value={studentForm.birth_date}
                  onChange={(e) =>
                    setStudentForm((f) => ({ ...f, birth_date: e.target.value }))
                  }
                  className="rounded-xl"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Anak Ke-</Label>
                <Input
                  type="number"
                  min={1}
                  value={studentForm.anakKe}
                  onChange={(e) =>
                    setStudentForm((f) => ({ ...f, anakKe: e.target.value }))
                  }
                  placeholder="1"
                  className="rounded-xl"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Jumlah Saudara Kandung</Label>
                <Input
                  type="number"
                  min={0}
                  value={studentForm.jumlahSaudara}
                  onChange={(e) =>
                    setStudentForm((f) => ({ ...f, jumlahSaudara: e.target.value }))
                  }
                  placeholder="2"
                  className="rounded-xl"
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="submit"
                disabled={savingStudent}
                className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white"
              >
                {savingStudent && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Simpan / Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Move Class Dialog */}
      <Dialog open={moveDialogOpen} onOpenChange={setMoveDialogOpen}>
        <DialogContent className="rounded-2xl max-w-sm">
          <DialogHeader>
            <DialogTitle>Pindah Kelas / Move Class</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-xs text-slate-600">
              Memindahkan <strong>{moveTargetIds.length}</strong> siswa ke kelas tujuan:
            </p>
            <Select value={targetClassId} onValueChange={setTargetClassId}>
              <SelectTrigger className="rounded-xl">
                <SelectValue placeholder="Pilih kelas tujuan..." />
              </SelectTrigger>
              <SelectContent>
                {classes.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button
              type="button"
              onClick={handleMoveClass}
              disabled={movingClass || !targetClassId}
              className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white"
            >
              {movingClass && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Pindahkan / Move
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
