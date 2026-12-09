import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck2, Info, Loader2, MessageCircle, Send } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useParentChildren } from "@/hooks/useParentChildren";
import { useToast } from "@/hooks/use-toast";
import { BilingualHeading } from "@/components/shared/BilingualHeading";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

type AttStatus = "H" | "S" | "I" | "A";

interface AttendanceRow {
  id: string;
  student_id: string;
  attendance_date: string;
  status: AttStatus;
  check_in_at: string | null;
  scan_method: string | null;
  source?: string | null;
  notes: string | null;
}

function getDateRange(start: string, end: string): string[] {
  const s = new Date(`${start}T00:00:00`);
  const e = new Date(`${end}T00:00:00`);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e < s) return [];
  const dates: string[] = [];
  const cur = new Date(s);
  while (cur <= e && dates.length < 31) {
    dates.push(cur.toISOString().slice(0, 10));
    cur.setDate(cur.getDate() + 1);
  }
  return dates;
}

const STATUS_BADGE: Record<AttStatus, { label: string; cls: string }> = {
  H: { label: "Hadir", cls: "bg-teal-50 text-teal-800 border-teal-200" },
  S: { label: "Sakit", cls: "bg-amber-50 text-amber-800 border-amber-200" },
  I: { label: "Izin", cls: "bg-blue-50 text-blue-800 border-blue-200" },
  A: { label: "Alpa", cls: "bg-rose-50 text-rose-800 border-rose-200" },
};

function formatSourceLabel(row: AttendanceRow): string {
  const src = row.source || row.scan_method;
  if (src === "parent_app") return "Aplikasi Ortu";
  if (src === "whatsapp") return "Info WA";
  if (src === "teacher_manual" || src === "manual") return "Input Guru/WA";
  if (src === "auto_absent" || src === "auto_close") return "Otomatis";
  return "QR";
}

export default function ParentAttendancePage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const {
    children,
    selectedChildId: activeChildId,
    setSelectedChildId: setActiveChildId,
    selectedChild: activeChild,
  } = useParentChildren();

  const todayStr = new Date().toISOString().slice(0, 10);
  const [selectedMonth, setSelectedMonth] = useState(todayStr.slice(0, 7));
  const [startDate, setStartDate] = useState(todayStr);
  const [endDate, setEndDate] = useState(todayStr);
  const [leaveType, setLeaveType] = useState<"S" | "I">("S");
  const [reason, setReason] = useState("");

  const { data: records = [], isLoading } = useQuery({
    queryKey: ["parent-attendance", activeChildId, selectedMonth],
    enabled: Boolean(activeChildId),
    queryFn: async () => {
      const { data, error } = await (supabase as unknown as {
        from: (t: string) => {
          select: (c: string) => {
            eq: (k: string, v: string) => {
              gte: (k2: string, v2: string) => {
                lte: (k3: string, v3: string) => {
                  order: (k4: string, o: { ascending: boolean }) => Promise<{
                    data: AttendanceRow[] | null;
                    error: Error | null;
                  }>;
                };
              };
            };
          };
        };
      })
        .from("student_attendance")
        .select("*")
        .eq("student_id", activeChildId)
        .gte("attendance_date", `${selectedMonth}-01`)
        .lte("attendance_date", `${selectedMonth}-31`)
        .order("attendance_date", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: schoolWa = "" } = useQuery({
    queryKey: ["school-wa-number"],
    queryFn: async () => {
      const { data } = await supabase
        .from("site_content")
        .select("content")
        .eq("key", "school_profile")
        .maybeSingle();
      const raw = (data?.content as { whatsapp?: string; phone?: string } | null)?.whatsapp ||
        (data?.content as { whatsapp?: string; phone?: string } | null)?.phone ||
        "";
      const digits = raw.replace(/\D/g, "");
      if (digits.startsWith("0")) return `62${digits.slice(1)}`;
      return digits;
    },
  });

  const kpi = useMemo(() => {
    const counts = { H: 0, S: 0, I: 0, A: 0 };
    for (const r of records) {
      if (r.status in counts) counts[r.status as AttStatus] += 1;
    }
    return counts;
  }, [records]);

  const submitLeaveMutation = useMutation({
    mutationFn: async () => {
      if (!activeChildId) throw new Error("Data anak belum dipilih.");
      if (!reason.trim()) throw new Error("Keterangan / alasan wajib diisi.");
      const dates = getDateRange(startDate, endDate);
      if (dates.length === 0) throw new Error("Rentang tanggal tidak valid.");

      const existingPresentDates = new Set(
        records
          .filter((r) => r.status === "H" && dates.includes(r.attendance_date))
          .map((r) => r.attendance_date)
      );
      const targetDates = dates.filter((d) => !existingPresentDates.has(d));
      if (targetDates.length === 0) {
        throw new Error("Ananda sudah tercatat Hadir (QR) pada tanggal tersebut.");
      }

      const nowIso = new Date().toISOString();
      const rows = targetDates.map((d) => ({
        student_id: activeChildId,
        attendance_date: d,
        status: leaveType,
        scan_method: "manual",
        source: "parent_app",
        submitted_by: user?.id ?? null,
        notes: reason.trim(),
        updated_at: nowIso,
      }));

      const { error } = await (supabase as unknown as {
        from: (t: string) => {
          upsert: (v: unknown, o: { onConflict: string }) => Promise<{ error: Error | null }>;
        };
      })
        .from("student_attendance")
        .upsert(rows, { onConflict: "student_id,attendance_date" });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["parent-attendance", activeChildId] });
      setReason("");
      toast({
        title: "Informasi izin/sakit terkirim",
        description: "Data kehadiran ananda berhasil diperbarui untuk guru & sekolah.",
      });
    },
    onError: (err: Error) => {
      toast({
        title: "Gagal mengirim izin/sakit",
        description: err.message,
        variant: "destructive",
      });
    },
  });

  const handleOpenWhatsApp = () => {
    const childName = activeChild?.full_name || "Ananda";
    const dateText =
      startDate === endDate ? startDate : `${startDate} s.d. ${endDate}`;
    const typeLabel = leaveType === "S" ? "Sakit" : "Izin";
    const msg = `Assalamu'alaikum Ustadzah, izin menginformasikan bahwa ananda ${childName} pada tanggal ${dateText} tidak dapat hadir karena ${typeLabel}: ${
      reason.trim() || "-"
    }. Terima kasih.`;
    const base = schoolWa ? `https://wa.me/${schoolWa}` : "https://wa.me/";
    window.open(`${base}?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="space-y-6 pb-20">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <BilingualHeading
          idText="Kehadiran & Izin Anak"
          enText="Child Attendance & Leave"
          subtitleId="Pantau riwayat kehadiran harian dan kirim informasi izin/sakit"
          subtitleEn="Monitor daily attendance and submit sick/permission notices"
        />

        <div className="flex flex-wrap items-center gap-2">
          {children.length > 1 && (
            <Select value={activeChildId} onValueChange={setActiveChildId}>
              <SelectTrigger className="w-52 rounded-xl bg-white">
                <SelectValue placeholder="Pilih anak..." />
              </SelectTrigger>
              <SelectContent>
                {children.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.full_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="w-40 rounded-xl bg-white"
          />
        </div>
      </div>

      {/* 4 Summary KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Card className="border-teal-200 bg-teal-50/40">
          <CardContent className="p-4">
            <p className="text-xs font-semibold text-teal-800">Hadir</p>
            <p className="text-2xl font-extrabold text-teal-900 mt-1">{kpi.H}</p>
          </CardContent>
        </Card>
        <Card className="border-amber-200 bg-amber-50/40">
          <CardContent className="p-4">
            <p className="text-xs font-semibold text-amber-800">Sakit</p>
            <p className="text-2xl font-extrabold text-amber-900 mt-1">{kpi.S}</p>
          </CardContent>
        </Card>
        <Card className="border-blue-200 bg-blue-50/40">
          <CardContent className="p-4">
            <p className="text-xs font-semibold text-blue-800">Izin</p>
            <p className="text-2xl font-extrabold text-blue-900 mt-1">{kpi.I}</p>
          </CardContent>
        </Card>
        <Card className="border-rose-200 bg-rose-50/40">
          <CardContent className="p-4">
            <p className="text-xs font-semibold text-rose-800">Alpa</p>
            <p className="text-2xl font-extrabold text-rose-900 mt-1">{kpi.A}</p>
          </CardContent>
        </Card>
      </div>

      {/* Ajukan Izin / Sakit */}
      <Card className="montessori-card">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-bold text-slate-800 flex items-center gap-2">
            <CalendarCheck2 className="h-4 w-4 text-teal-700" />
            Ajukan Izin / Sakit / <span className="italic font-normal">Submit Leave Notice</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-3 flex items-start gap-2.5 text-xs text-teal-950">
            <Info className="h-4 w-4 text-teal-700 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Jika berhalangan mengirim lewat aplikasi, Ayah/Bunda dapat menginformasikan via
              WhatsApp sekolah. Apabila tidak ada konfirmasi kehadiran/izin/sakit hingga batas
              akhir hari sekolah, ketidakhadiran otomatis tercatat sebagai{" "}
              <strong>Alpa (Tanpa Keterangan)</strong>.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Tanggal Mulai</Label>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  if (e.target.value > endDate) setEndDate(e.target.value);
                }}
                className="rounded-xl bg-white"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Tanggal Selesai</Label>
              <Input
                type="date"
                value={endDate}
                min={startDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="rounded-xl bg-white"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Jenis Ketidakhadiran</Label>
              <Select value={leaveType} onValueChange={(v) => setLeaveType(v as "S" | "I")}>
                <SelectTrigger className="rounded-xl bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="S">Sakit (Sick)</SelectItem>
                  <SelectItem value="I">Izin (Permission)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Keterangan / Alasan *</Label>
            <Textarea
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Contoh: Demam sejak semalam, istirahat di rumah..."
              className="rounded-xl bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              disabled={submitLeaveMutation.isPending || !activeChildId}
              onClick={() => submitLeaveMutation.mutate()}
              className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white"
            >
              {submitLeaveMutation.isPending ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Send className="h-4 w-4 mr-2" />
              )}
              Kirim Info Izin / Sakit
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={handleOpenWhatsApp}
              className="rounded-xl border-emerald-300 text-emerald-800 hover:bg-emerald-50"
            >
              <MessageCircle className="h-4 w-4 mr-2" />
              Kirim Info via WhatsApp
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Riwayat Kehadiran Harian */}
      <Card className="montessori-card">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-bold text-slate-800">
            Riwayat Kehadiran Harian
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-sm text-slate-500 py-6 text-center">Memuat riwayat...</p>
          ) : records.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              Belum ada catatan kehadiran pada bulan ini.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-600">
                    <th className="py-2 px-2 text-left">Tanggal</th>
                    <th className="py-2 px-2 text-left">Status</th>
                    <th className="py-2 px-2 text-left">Jam Masuk</th>
                    <th className="py-2 px-2 text-left">Sumber</th>
                    <th className="py-2 px-2 text-left">Keterangan</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((r) => {
                    const meta = STATUS_BADGE[r.status] ?? STATUS_BADGE.H;
                    return (
                      <tr key={r.id} className="border-b border-slate-100">
                        <td className="py-2.5 px-2 font-medium text-slate-900 whitespace-nowrap">
                          {new Date(`${r.attendance_date}T00:00:00`).toLocaleDateString("id-ID", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </td>
                        <td className="py-2.5 px-2">
                          <Badge variant="outline" className={meta.cls}>
                            {meta.label}
                          </Badge>
                        </td>
                        <td className="py-2.5 px-2 text-slate-600">
                          {r.check_in_at
                            ? new Date(r.check_in_at).toLocaleTimeString("id-ID", {
                                hour: "2-digit",
                                minute: "2-digit",
                              })
                            : "—"}
                        </td>
                        <td className="py-2.5 px-2 text-slate-600">
                          {formatSourceLabel(r)}
                        </td>
                        <td className="py-2.5 px-2 text-slate-700">{r.notes || "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
