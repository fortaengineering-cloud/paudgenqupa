import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarRange, CheckCircle2, Loader2, Plus, School, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { BilingualHeading } from "@/components/shared/BilingualHeading";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import type { AcademicYear, ReportTerm, SchoolClass } from "@/types/database";

export default function AdminPeriodsPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [yearDialog, setYearDialog] = useState(false);
  const [termDialog, setTermDialog] = useState(false);
  const [classDialog, setClassDialog] = useState(false);

  const [yearForm, setYearForm] = useState({
    name: "",
    start_date: "",
    end_date: "",
    is_active: false,
  });

  const [termForm, setTermForm] = useState({
    academic_year_id: "",
    name: "",
    name_en: "",
    semester: 1,
    start_date: "",
    end_date: "",
    report_date: "",
    is_active: false,
  });

  const [classForm, setClassForm] = useState({
    name: "",
    level: "",
    academic_year_id: "",
    homeroom_teacher: "",
    capacity: 15,
  });

  const { data, isLoading } = useQuery({
    queryKey: ["admin-periods-classes"],
    queryFn: async () => {
      const [yearsRes, termsRes, classesRes] = await Promise.all([
        supabase.from("academic_years").select("*").order("name", { ascending: false }),
        supabase
          .from("report_terms")
          .select("*, academic_year:academic_years(name)")
          .order("created_at", { ascending: false }),
        supabase
          .from("classes")
          .select("*, academic_year:academic_years(name)")
          .order("name", { ascending: true }),
      ]);
      if (yearsRes.error) throw yearsRes.error;
      if (termsRes.error) throw termsRes.error;
      if (classesRes.error) throw classesRes.error;

      return {
        years: (yearsRes.data ?? []) as AcademicYear[],
        terms: (termsRes.data ?? []) as ReportTerm[],
        classes: (classesRes.data ?? []) as SchoolClass[],
      };
    },
  });

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["admin-periods-classes"] });

  const createYear = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("academic_years").insert({
        name: yearForm.name.trim(),
        start_date: yearForm.start_date || null,
        end_date: yearForm.end_date || null,
        is_active: yearForm.is_active,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      setYearDialog(false);
      setYearForm({ name: "", start_date: "", end_date: "", is_active: false });
      toast({ title: "Tahun Ajaran Ditambahkan / Academic Year Added" });
    },
    onError: (e: Error) =>
      toast({ title: "Gagal / Error", description: e.message, variant: "destructive" }),
  });

  const createTerm = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("report_terms").insert({
        academic_year_id: termForm.academic_year_id,
        name: termForm.name.trim(),
        name_en: termForm.name_en.trim() || null,
        semester: termForm.semester,
        start_date: termForm.start_date || null,
        end_date: termForm.end_date || null,
        report_date: termForm.report_date || null,
        is_active: termForm.is_active,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      setTermDialog(false);
      toast({ title: "Semester Ditambahkan / Term Added" });
    },
    onError: (e: Error) =>
      toast({ title: "Gagal / Error", description: e.message, variant: "destructive" }),
  });

  const createClass = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("classes").insert({
        name: classForm.name.trim(),
        level: classForm.level.trim() || null,
        academic_year_id: classForm.academic_year_id || null,
        homeroom_teacher: classForm.homeroom_teacher.trim() || null,
        capacity: Number(classForm.capacity) || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      setClassDialog(false);
      setClassForm({ name: "", level: "", academic_year_id: "", homeroom_teacher: "", capacity: 15 });
      toast({ title: "Kelas Ditambahkan / Class Added" });
    },
    onError: (e: Error) =>
      toast({ title: "Gagal / Error", description: e.message, variant: "destructive" }),
  });

  const toggleActiveYear = useMutation({
    mutationFn: async (year: AcademicYear) => {
      const { error } = await supabase
        .from("academic_years")
        .update({ is_active: !year.is_active })
        .eq("id", year.id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });

  const toggleActiveTerm = useMutation({
    mutationFn: async (term: ReportTerm) => {
      const { error } = await supabase
        .from("report_terms")
        .update({ is_active: !term.is_active })
        .eq("id", term.id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });

  const deleteRow = useMutation({
    mutationFn: async ({
      table,
      id,
    }: {
      table: "academic_years" | "report_terms" | "classes";
      id: string;
    }) => {
      const { error } = await supabase.from(table).delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      toast({ title: "Dihapus / Deleted" });
    },
    onError: (e: Error) =>
      toast({ title: "Gagal menghapus", description: e.message, variant: "destructive" }),
  });

  return (
    <div className="space-y-6">
      <BilingualHeading
        idText="Tahun Ajaran, Semester & Kelas"
        enText="Academic Years, Terms & Classes"
        subtitleId="Kelola periode akademik, semester rapor, dan rombongan belajar"
        subtitleEn="Manage school years, report terms, and classrooms"
      />

      <Tabs defaultValue="years">
        <TabsList className="bg-[#EFEAE0] p-1 rounded-xl h-auto flex-wrap">
          <TabsTrigger value="years" className="rounded-lg py-2 px-4 text-xs sm:text-sm font-semibold">
            <CalendarRange className="h-4 w-4 mr-2" />
            Tahun Ajaran / Academic Years
          </TabsTrigger>
          <TabsTrigger value="terms" className="rounded-lg py-2 px-4 text-xs sm:text-sm font-semibold">
            Semester Rapor / Report Terms
          </TabsTrigger>
          <TabsTrigger value="classes" className="rounded-lg py-2 px-4 text-xs sm:text-sm font-semibold">
            <School className="h-4 w-4 mr-2" />
            Kelas / Classes
          </TabsTrigger>
        </TabsList>

        <TabsContent value="years" className="mt-4 space-y-3">
          <div className="flex justify-end">
            <Button
              onClick={() => setYearDialog(true)}
              className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white"
            >
              <Plus className="h-4 w-4 mr-2" />
              Tambah Tahun Ajaran / Add Year
            </Button>
          </div>
          {isLoading ? (
            <Card className="montessori-card p-6 text-sm text-slate-500">Memuat...</Card>
          ) : (
            (data?.years ?? []).map((y) => (
              <Card key={y.id} className="montessori-card">
                <CardContent className="p-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-semibold text-slate-900">{y.name}</p>
                      {y.is_active && (
                        <Badge className="bg-teal-100 text-teal-800 border border-teal-200">
                          <CheckCircle2 className="h-3 w-3 mr-1" />
                          Aktif / Active
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {y.start_date || "—"} s/d {y.end_date || "—"}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <Switch
                      checked={y.is_active}
                      onCheckedChange={() => toggleActiveYear.mutate(y)}
                    />
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => deleteRow.mutate({ table: "academic_years", id: y.id })}
                      className="text-red-600 hover:bg-red-50 rounded-xl"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="terms" className="mt-4 space-y-3">
          <div className="flex justify-end">
            <Button
              onClick={() => setTermDialog(true)}
              className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white"
            >
              <Plus className="h-4 w-4 mr-2" />
              Tambah Semester / Add Term
            </Button>
          </div>
          {(data?.terms ?? []).map((t) => (
            <Card key={t.id} className="montessori-card">
              <CardContent className="p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-semibold text-slate-900">
                      {t.name} {t.name_en ? `/ ${t.name_en}` : ""}
                    </p>
                    {t.is_active && (
                      <Badge className="bg-teal-100 text-teal-800 border border-teal-200">
                        Aktif / Active
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    TA: {t.academic_year?.name || "—"} • Semester {t.semester} • Tgl Rapor:{" "}
                    {t.report_date || "—"}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <Switch
                    checked={t.is_active}
                    onCheckedChange={() => toggleActiveTerm.mutate(t)}
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => deleteRow.mutate({ table: "report_terms", id: t.id })}
                    className="text-red-600 hover:bg-red-50 rounded-xl"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="classes" className="mt-4 space-y-3">
          <div className="flex justify-end">
            <Button
              onClick={() => setClassDialog(true)}
              className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white"
            >
              <Plus className="h-4 w-4 mr-2" />
              Tambah Kelas / Add Class
            </Button>
          </div>
          {(data?.classes ?? []).map((c) => (
            <Card key={c.id} className="montessori-card">
              <CardContent className="p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="font-semibold text-slate-900">
                    {c.name}{" "}
                    {c.level && (
                      <span className="text-xs font-medium text-teal-700 ml-1">
                        ({c.level})
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Wali Kelas / Teacher: {c.homeroom_teacher || "—"} • Kapasitas:{" "}
                    {c.capacity ?? "—"} • TA: {c.academic_year?.name || "—"}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => deleteRow.mutate({ table: "classes", id: c.id })}
                  className="text-red-600 hover:bg-red-50 rounded-xl"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </CardContent>
            </Card>
          ))}
        </TabsContent>
      </Tabs>

      {/* Academic Year Dialog */}
      <Dialog open={yearDialog} onOpenChange={setYearDialog}>
        <DialogContent className="rounded-2xl max-w-md">
          <DialogHeader>
            <DialogTitle>Tambah Tahun Ajaran / Add Academic Year</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createYear.mutate();
            }}
            className="space-y-3"
          >
            <div className="space-y-1.5">
              <Label>Nama Tahun Ajaran / Name *</Label>
              <Input
                value={yearForm.name}
                onChange={(e) => setYearForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="2026/2027"
                required
                className="rounded-xl"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Mulai / Start Date</Label>
                <Input
                  type="date"
                  value={yearForm.start_date}
                  onChange={(e) => setYearForm((f) => ({ ...f, start_date: e.target.value }))}
                  className="rounded-xl"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Selesai / End Date</Label>
                <Input
                  type="date"
                  value={yearForm.end_date}
                  onChange={(e) => setYearForm((f) => ({ ...f, end_date: e.target.value }))}
                  className="rounded-xl"
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                type="submit"
                disabled={createYear.isPending}
                className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white"
              >
                {createYear.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Simpan / Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Report Term Dialog */}
      <Dialog open={termDialog} onOpenChange={setTermDialog}>
        <DialogContent className="rounded-2xl max-w-md">
          <DialogHeader>
            <DialogTitle>Tambah Semester Rapor / Add Report Term</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createTerm.mutate();
            }}
            className="space-y-3"
          >
            <div className="space-y-1.5">
              <Label>Tahun Ajaran / Academic Year *</Label>
              <Select
                value={termForm.academic_year_id}
                onValueChange={(v) => setTermForm((f) => ({ ...f, academic_year_id: v }))}
              >
                <SelectTrigger className="rounded-xl">
                  <SelectValue placeholder="Pilih tahun ajaran" />
                </SelectTrigger>
                <SelectContent>
                  {(data?.years ?? []).map((y) => (
                    <SelectItem key={y.id} value={y.id}>
                      {y.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Nama (ID) *</Label>
                <Input
                  value={termForm.name}
                  onChange={(e) => setTermForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="Semester 1 (Ganjil)"
                  required
                  className="rounded-xl"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Name (EN)</Label>
                <Input
                  value={termForm.name_en}
                  onChange={(e) => setTermForm((f) => ({ ...f, name_en: e.target.value }))}
                  placeholder="First Semester"
                  className="rounded-xl"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Semester</Label>
                <Input
                  type="number"
                  min={1}
                  max={2}
                  value={termForm.semester}
                  onChange={(e) =>
                    setTermForm((f) => ({ ...f, semester: Number(e.target.value) || 1 }))
                  }
                  className="rounded-xl"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Tanggal Rapor / Report Date</Label>
                <Input
                  type="date"
                  value={termForm.report_date}
                  onChange={(e) => setTermForm((f) => ({ ...f, report_date: e.target.value }))}
                  className="rounded-xl"
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                type="submit"
                disabled={createTerm.isPending || !termForm.academic_year_id}
                className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white"
              >
                {createTerm.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Simpan / Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Class Dialog */}
      <Dialog open={classDialog} onOpenChange={setClassDialog}>
        <DialogContent className="rounded-2xl max-w-md">
          <DialogHeader>
            <DialogTitle>Tambah Kelas / Add Class</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createClass.mutate();
            }}
            className="space-y-3"
          >
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Nama Kelas / Class Name *</Label>
                <Input
                  value={classForm.name}
                  onChange={(e) => setClassForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="Kelas Al-Fatih"
                  required
                  className="rounded-xl"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Jenjang / Level</Label>
                <Input
                  value={classForm.level}
                  onChange={(e) => setClassForm((f) => ({ ...f, level: e.target.value }))}
                  placeholder="TK A / TK B / KB"
                  className="rounded-xl"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Tahun Ajaran / Academic Year</Label>
              <Select
                value={classForm.academic_year_id}
                onValueChange={(v) => setClassForm((f) => ({ ...f, academic_year_id: v }))}
              >
                <SelectTrigger className="rounded-xl">
                  <SelectValue placeholder="Pilih tahun ajaran" />
                </SelectTrigger>
                <SelectContent>
                  {(data?.years ?? []).map((y) => (
                    <SelectItem key={y.id} value={y.id}>
                      {y.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Wali Kelas / Homeroom Teacher</Label>
                <Input
                  value={classForm.homeroom_teacher}
                  onChange={(e) =>
                    setClassForm((f) => ({ ...f, homeroom_teacher: e.target.value }))
                  }
                  placeholder="Ustadzah Aisyah"
                  className="rounded-xl"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Kapasitas / Capacity</Label>
                <Input
                  type="number"
                  value={classForm.capacity}
                  onChange={(e) =>
                    setClassForm((f) => ({ ...f, capacity: Number(e.target.value) || 15 }))
                  }
                  className="rounded-xl"
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                type="submit"
                disabled={createClass.isPending}
                className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white"
              >
                {createClass.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Simpan / Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
