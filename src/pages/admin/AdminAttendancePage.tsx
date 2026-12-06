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
  const [totalHariKbm, setTotalHariKbm] = useState<number>(() => {
    const saved = localStorage.getItem("tunas_total_hari_kbm");
    const parsed = saved ? Number(saved) : 83;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 83;
  });
  const [syncingKbm, setSyncingKbm] = useState(false);
  const [selections, setSelections] = useState<Record<string, AttendanceCode>>({});
  const [saving, setSaving] = useState(false);
  const [dailyLog, setDailyLog] = useState<Record<string, Record<string, AttendanceCode>>>(() => {
    try {
      const raw = localStorage.getItem("tunas_manual_attendance_log");
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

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
          const nextS = field === "attendance_sick" ? (existing.attendance_sick ?? 0) + 1 : existing.attendance_sick ?? 0;
          const nextI = field === "attendance_excused" ? (existing.attendance_excused ?? 0) + 1 : existing.attendance_excused ?? 0;
          const nextA = field === "attendance_absent" ? (existing.attendance_absent ?? 0) + 1 : existing.attendance_absent ?? 0;
          const nextH =
            field === "attendance_present"
              ? (existing.attendance_present ?? 0) + 1
              : Math.max(0, totalHariKbm - (nextS + nextI + nextA));
          const { error } = await supabase
            .from("student_reports")
            .update({
              attendance_present: nextH,
              attendance_sick: nextS,
              attendance_excused: nextI,
              attendance_absent: nextA,
              updated_at: new Date().toISOString(),
            })
            .eq("id", existing.id);
          if (error) throw error;
        } else {
          const initS = field === "attendance_sick" ? 1 : 0;
          const initI = field === "attendance_excused" ? 1 : 0;
          const initA = field === "attendance_absent" ? 1 : 0;
          const initH = Math.max(0, totalHariKbm - (initS + initI + initA));
          const { error } = await supabase.from("student_reports").insert({
            student_id: studentId,
            term_id: data.activeTerm.id,
            attendance_present: initH,
            attendance_sick: initS,
            attendance_excused: initI,
            attendance_absent: initA,
          });
          if (error) throw error;
        }
      }

      const nextLog = { ...dailyLog };
      for (const [studentId, code] of entries) {
        nextLog[studentId] = { ...(nextLog[studentId] ?? {}), [date]: code };
      }
      setDailyLog(nextLog);
      localStorage.setItem("tunas_manual_attendance_log", JSON.stringify(nextLog));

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

  const handleSyncTotalKbm = async () => {
    if (!data?.activeTerm) return;
    setSyncingKbm(true);
    try {
      localStorage.setItem("tunas_total_hari_kbm", String(totalHariKbm));
      for (const s of data.students) {
        const existing = data.reportsMap[s.id];
        const sick = existing?.attendance_sick ?? 0;
        const excused = existing?.attendance_excused ?? 0;
        const absent = existing?.attendance_absent ?? 0;
        const present = Math.max(0, totalHariKbm - (sick + excused + absent));

        if (existing) {
          const { error } = await supabase
            .from("student_reports")
            .update({ attendance_present: present, updated_at: new Date().toISOString() })
            .eq("id", existing.id);
          if (error) throw error;
        } else {
          const { error } = await supabase.from("student_reports").insert({
            student_id: s.id,
            term_id: data.activeTerm.id,
            attendance_present: present,
            attendance_sick: 0,
            attendance_excused: 0,
            attendance_absent: 0,
          });
          if (error) throw error;
        }
      }
      await queryClient.invalidateQueries({ queryKey: ["admin-manual-attendance"] });
      toast({
        title: "Hari Masuk Diperbarui",
        description: `Total Hari KBM (${totalHariKbm}) berhasil diterapkan ke seluruh murid.`,
      });
    } catch (err) {
      toast({
        title: "Gagal memperbarui Hari KBM",
        description: err instanceof Error ? err.message : "Terjadi kesalahan.",
        variant: "destructive",
      });
    } finally {
      setSyncingKbm(false);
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

        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Label className="text-xs text-slate-500">Total Hari KBM</Label>
            <div className="flex items-center gap-1.5">
              <Input
                type="number"
                min={0}
                value={totalHariKbm}
                onChange={(e) => setTotalHariKbm(Math.max(0, Number(e.target.value) || 0))}
                className="rounded-xl bg-white w-20"
              />
              <Button
                type="button"
                variant="outline"
                onClick={handleSyncTotalKbm}
                disabled={syncingKbm}
                className="rounded-xl border-teal-200 text-teal-800 hover:bg-teal-50 text-xs"
              >
                {syncingKbm ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Hitung Hadir"}
              </Button>
            </div>
          </div>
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
                      {(() => {
                        const log = dailyLog[s.id] ?? {};
                        const datesFor = (code: AttendanceCode) =>
                          Object.entries(log)
                            .filter(([, c]) => c === code)
                            .sort(([a], [b]) => a.localeCompare(b))
                            .map(([d]) => `${d.slice(8, 10)}${d.slice(5, 7)}${d.slice(2, 4)}`);
                        const fmt = (code: AttendanceCode) => {
                          const list = datesFor(code);
                          return list.length > 0 ? ` (${list.join(", ")})` : "";
                        };
                        return (
                          <p className="text-xs text-slate-500">
                            NIS: {s.nis || "-"} • Rekap Semester:{" "}
                            <span className="font-medium text-teal-700">
                              H: {rep?.attendance_present ?? 0}
                              {fmt("H")}
                            </span>{" "}
                            | S: {rep?.attendance_sick ?? 0}
                            {fmt("S")} | I: {rep?.attendance_excused ?? 0}
                            {fmt("I")} | A: {rep?.attendance_absent ?? 0}
                            {fmt("A")}
                          </p>
                        );
                      })()}
                      {Object.keys(dailyLog[s.id] ?? {}).length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-1">
                          {Object.entries(dailyLog[s.id])
                            .sort(([a], [b]) => b.localeCompare(a))
                            .map(([d, c]) => (
                              <span
                                key={d}
                                className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-700 border border-slate-200"
                              >
                                {d.slice(8, 10)}/{d.slice(5, 7)}: {c}
                              </span>
                            ))}
                        </div>
                      )}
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
                            onClick={() => {
                              const existingCode = dailyLog[s.id]?.[date];
                              if (existingCode && selections[s.id] !== code) {
                                toast({
                                  title: `Sudah diinput pada ${date}`,
                                  description: `${s.full_name} pada tanggal ${date} sudah diinput ${existingCode} (${CODE_META[existingCode].label}).`,
                                });
                              }
                              setSelections((prev) => {
                                if (prev[s.id] === code) {
                                  const next = { ...prev };
                                  delete next[s.id];
                                  return next;
                                }
                                return { ...prev, [s.id]: code };
                              });
                            }}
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
