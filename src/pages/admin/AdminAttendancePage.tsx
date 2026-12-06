import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck, Check, Loader2, Save } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { BilingualHeading } from "@/components/shared/BilingualHeading";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type AttendanceCode = "H" | "S" | "I" | "A";

const CODE_META: Record<
  AttendanceCode,
  { label: string; activeClass: string; field: "attendance_present" | "attendance_sick" | "attendance_excused" | "attendance_absent" }
> = {
  H: {
    label: "Hadir",
    activeClass: "bg-teal-600 text-white border-teal-600 hover:bg-teal-700",
    field: "attendance_present",
  },
  S: {
    label: "Sakit",
    activeClass: "bg-amber-500 text-white border-amber-500 hover:bg-amber-600",
    field: "attendance_sick",
  },
  I: {
    label: "Izin",
    activeClass: "bg-blue-600 text-white border-blue-600 hover:bg-blue-700",
    field: "attendance_excused",
  },
  A: {
    label: "Alpa",
    activeClass: "bg-red-600 text-white border-red-600 hover:bg-red-700",
    field: "attendance_absent",
  },
};

export default function AdminAttendancePage() {
  const queryClient = useQueryClient();
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [selections, setSelections] = useState<Record<string, AttendanceCode>>({});
  const [saving, setSaving] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-manual-attendance"],
    queryFn: async () => {
      const [studentsRes, termsRes] = await Promise.all([
        supabase
          .from("students")
          .select("id, full_name, nis")
          .eq("status", "active")
          .order("full_name", { ascending: true }),
        supabase
          .from("report_terms")
          .select("id, title")
          .order("created_at", { ascending: false }),
      ]);

      const students = studentsRes.data ?? [];
      const terms = termsRes.data ?? [];
      const activeTerm = terms[0] ?? null;

      let reportsMap: Record<
        string,
        {
          id: string;
          attendance_present: number;
          attendance_sick: number;
          attendance_excused: number;
          attendance_absent: number;
        }
      > = {};

      if (activeTerm) {
        const { data: reports } = await supabase
          .from("student_reports")
          .select(
            "id, student_id, attendance_present, attendance_sick, attendance_excused, attendance_absent"
          )
          .eq("term_id", activeTerm.id);

        for (const r of reports ?? []) {
          reportsMap[r.student_id] = {
            id: r.id,
            attendance_present: r.attendance_present ?? 0,
            attendance_sick: r.attendance_sick ?? 0,
            attendance_excused: r.attendance_excused ?? 0,
            attendance_absent: r.attendance_absent ?? 0,
          };
        }
      }

      return { students, activeTerm, reportsMap };
    },
  });

  const handleSave = async () => {
    const entries = Object.entries(selections);
    if (entries.length === 0) {
      toast({
        title: "Pilih status absensi terlebih dahulu",
        description: "Klik tombol H, S, I, atau A di sebelah nama murid.",
        variant: "destructive",
      });
      return;
    }
    if (!data?.activeTerm) {
      toast({
        title: "Periode rapor aktif tidak ditemukan",
        variant: "destructive",
      });
      return;
    }

    setSaving(true);
    try {
      for (const [studentId, code] of entries) {
        const field = CODE_META[code].field;
        const existing = data.reportsMap[studentId];

        if (existing) {
          const nextVal = (existing[field] ?? 0) + 1;
          const { error } = await supabase
            .from("student_reports")
            .update({ [field]: nextVal, updated_at: new Date().toISOString() })
            .eq("id", existing.id);
          if (error) throw error;
        } else {
          const { error } = await supabase.from("student_reports").insert({
            student_id: studentId,
            term_id: data.activeTerm.id,
            [field]: 1,
          });
          if (error) throw error;
        }
      }

      setSelections({});
      await queryClient.invalidateQueries({ queryKey: ["admin-manual-attendance"] });
      toast({
        title: "Absensi Tersimpan / Attendance Saved",
        description: `${entries.length} data absensi tanggal ${date} berhasil ditambahkan ke rekap rapor.`,
      });
    } catch (err) {
      toast({
        title: "Gagal menyimpan absensi",
        description: err instanceof Error ? err.message : "Terjadi kesalahan.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const students = data?.students ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <BilingualHeading
          idText="Rekap Absensi Manual (H / S / I / A)"
          enText="Manual Attendance Entry"
          subtitleId="Input cepat absensi harian dari rekap WA untuk langsung masuk ke rapor"
          subtitleEn="Quick daily attendance entry synced to student report cards"
        />

        <div className="flex items-end gap-3">
          <div className="space-y-1">
            <Label className="text-xs text-slate-500">Tanggal Absensi</Label>
            <Input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="rounded-xl bg-white w-44"
            />
          </div>
          <Button
            type="button"
            onClick={handleSave}
            disabled={saving || Object.keys(selections).length === 0}
            className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
            ) : (
              <Save className="h-4 w-4 mr-1.5" />
            )}
            Simpan ({Object.keys(selections).length})
          </Button>
        </div>
      </div>

      <Card className="montessori-card">
        <CardHeader className="pb-3 border-b border-slate-100">
          <CardTitle className="text-base font-bold text-slate-900 flex items-center justify-between">
            <span className="flex items-center gap-2">
              <CalendarCheck className="h-4 w-4 text-teal-600" />
              Daftar Murid Aktif ({students.length})
            </span>
            {data?.activeTerm && (
              <Badge variant="outline" className="bg-teal-50 text-teal-800 border-teal-200">
                {data.activeTerm.title}
              </Badge>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4 sm:p-5">
          {isLoading ? (
            <div className="py-10 flex items-center justify-center text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin mr-2 text-teal-600" />
              Memuat daftar murid...
            </div>
          ) : students.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              Belum ada murid aktif.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {students.map((s) => {
                const selected = selections[s.id];
                const rep = data?.reportsMap[s.id];
                return (
                  <div
                    key={s.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <p className="font-semibold text-sm text-slate-900">{s.full_name}</p>
                      <p className="text-xs text-slate-500">
                        NIS: {s.nis || "-"} • Rekap Semester:{" "}
                        <span className="font-medium text-teal-700">
                          H: {rep?.attendance_present ?? 0}
                        </span>{" "}
                        | S: {rep?.attendance_sick ?? 0} | I: {rep?.attendance_excused ?? 0} | A:{" "}
                        {rep?.attendance_absent ?? 0}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {(["H", "S", "I", "A"] as AttendanceCode[]).map((code) => {
                        const isSelected = selected === code;
                        return (
                          <Button
                            key={code}
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              setSelections((prev) => {
                                if (prev[s.id] === code) {
                                  const next = { ...prev };
                                  delete next[s.id];
                                  return next;
                                }
                                return { ...prev, [s.id]: code };
                              })
                            }
                            className={`w-10 h-9 rounded-xl font-bold text-xs ${
                              isSelected
                                ? CODE_META[code].activeClass
                                : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                            }`}
                            title={CODE_META[code].label}
                          >
                            {isSelected && <Check className="h-3 w-3 mr-0.5" />}
                            {code}
                          </Button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
