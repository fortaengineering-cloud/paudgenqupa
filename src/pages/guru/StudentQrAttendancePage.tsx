import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Html5Qrcode } from "html5-qrcode";
import {
  Download,
  Loader2,
  QrCode,
  ShieldAlert,
  UserCheck,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { BilingualHeading } from "@/components/shared/BilingualHeading";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";

type AttStatus = "H" | "S" | "I" | "A";

interface StudentAttendanceRow {
  id: string;
  student_id: string;
  term_id: string | null;
  attendance_date: string;
  status: AttStatus;
  check_in_at: string | null;
  scan_method: "qr" | "manual" | "auto_close";
  recorded_by: string | null;
  recorded_by_name: string | null;
  notes: string | null;
  source?: string | null;
  acknowledged_at?: string | null;
}

function playBeep() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    gain.gain.setValueAtTime(0.1, ctx.currentTime);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
  } catch {
    // Ignore audio errors
  }
}

export default function StudentQrAttendancePage() {
  const { user, profile } = useAuth();
  const queryClient = useQueryClient();
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const scanLockRef = useRef<Record<string, number>>({});
  const [scanning, setScanning] = useState(false);
  const [scanMode, setScanMode] = useState<"masuk" | "pulang">("masuk");
  const [pendingQrStudent, setPendingQrStudent] = useState<{
    id: string;
    full_name: string;
  } | null>(null);
  const [showManualLeaveForm, setShowManualLeaveForm] = useState(false);
  const [leaveStudentId, setLeaveStudentId] = useState("");
  const [leaveStartDate, setLeaveStartDate] = useState(
    () => new Date().toISOString().slice(0, 10)
  );
  const [leaveEndDate, setLeaveEndDate] = useState(
    () => new Date().toISOString().slice(0, 10)
  );
  const [leaveStatus, setLeaveStatus] = useState<AttStatus>("S");
  const [leaveSource, setLeaveSource] = useState<"whatsapp" | "teacher_manual">("whatsapp");
  const [leaveNotes, setLeaveNotes] = useState("");
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedMonth, setSelectedMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [recapMode, setRecapMode] = useState<"month" | "term">("month");
  const [noteModal, setNoteModal] = useState<{
    studentId: string;
    studentName: string;
    status: "I" | "S";
    notes: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);

  const teacherName = profile?.name || user?.email?.split("@")[0] || "Ustadzah";

  const { data: baseData } = useQuery({
    queryKey: ["student-qr-base"],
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
      return {
        students: studentsRes.data ?? [],
        activeTerm: termsRes.data?.[0] ?? null,
      };
    },
  });

  const students = baseData?.students ?? [];
  const activeTerm = baseData?.activeTerm ?? null;

  const { data: dailyRecords = [] } = useQuery({
    queryKey: ["student-attendance-daily", selectedDate],
    queryFn: async () => {
      const { data, error } = await (supabase as unknown as {
        from: (t: string) => {
          select: (c: string) => {
            eq: (k: string, v: string) => Promise<{
              data: StudentAttendanceRow[] | null;
              error: Error | null;
            }>;
          };
        };
      })
        .from("student_attendance")
        .select("*")
        .eq("attendance_date", selectedDate);
      if (error) return [];
      return data ?? [];
    },
  });

  const { data: recapRecords = [] } = useQuery({
    queryKey: ["student-attendance-recap", recapMode, selectedMonth, activeTerm?.id],
    queryFn: async () => {
      const table = (supabase as unknown as {
        from: (t: string) => {
          select: (c: string) => {
            gte: (k: string, v: string) => {
              lte: (k2: string, v2: string) => Promise<{ data: StudentAttendanceRow[] | null }>;
            };
            eq: (k: string, v: string) => Promise<{ data: StudentAttendanceRow[] | null }>;
          };
        };
      }).from("student_attendance");

      if (recapMode === "month") {
        const { data } = await table
          .select("*")
          .gte("attendance_date", `${selectedMonth}-01`)
          .lte("attendance_date", `${selectedMonth}-31`);
        return data ?? [];
      }
      if (!activeTerm?.id) return [];
      const { data } = await table.select("*").eq("term_id", activeTerm.id);
      return data ?? [];
    },
  });

  const dailyMap: Record<string, StudentAttendanceRow> = {};
  for (const r of dailyRecords) {
    dailyMap[r.student_id] = r;
  }

  const upsertAttendance = async (params: {
    studentId: string;
    status: AttStatus;
    scanMethod: "qr" | "manual" | "auto_close";
    notes?: string;
    dateStr?: string;
  }) => {
    const targetDate = params.dateStr || selectedDate;
    const existing = dailyMap[params.studentId];
    const nowIso = new Date().toISOString();

    const table = (supabase as unknown as {
      from: (t: string) => {
        upsert: (
          v: unknown,
          opts: { onConflict: string }
        ) => Promise<{ error: Error | null }>;
      };
    }).from("student_attendance");

    const payload = {
      student_id: params.studentId,
      term_id: activeTerm?.id ?? null,
      attendance_date: targetDate,
      status: params.status,
      check_in_at: params.status === "H" ? nowIso : null,
      scan_method: params.scanMethod,
      recorded_by: user?.id ?? null,
      recorded_by_name: teacherName,
      notes: params.notes?.trim() || null,
      updated_at: nowIso,
    };

    const { error } = await table.upsert(payload, {
      onConflict: "student_id,attendance_date",
    });

    if (error) throw error;
    await queryClient.invalidateQueries({ queryKey: ["student-attendance-daily", targetDate] });
    await queryClient.invalidateQueries({ queryKey: ["student-attendance-recap"] });
  };

  const handleQrDecoded = async (decodedText: string) => {
    if (pendingQrStudent) return; // Pause scanning while teacher picks A/B/C
    const nowMs = Date.now();
    const lastScan = scanLockRef.current[decodedText] ?? 0;
    if (nowMs - lastScan < 3000) return;
    scanLockRef.current[decodedText] = nowMs;

    const matched = students.find(
      (s) => s.nis && (decodedText.trim() === s.nis || decodedText.includes(s.nis))
    );
    if (!matched) {
      toast({
        title: "QR tidak dikenali",
        description: `Kode "${decodedText}" tidak cocok dengan NIS murid aktif.`,
        variant: "destructive",
      });
      return;
    }

    playBeep();
    setPendingQrStudent({ id: matched.id, full_name: matched.full_name });
  };

  const handleConfirmQrChoice = async (choiceLabel: string) => {
    if (!pendingQrStudent) return;
    const todayStr = new Date().toISOString().slice(0, 10);
    const jam = new Date().toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
    });
    const existing = dailyMap[pendingQrStudent.id];
    const prefix = scanMode === "masuk" ? "Masuk" : "Pulang";
    const entryNote = `${prefix}: ${choiceLabel} (${jam})`;
    const combinedNotes = existing?.notes
      ? `${existing.notes} | ${entryNote}`
      : entryNote;

    setSaving(true);
    try {
      await upsertAttendance({
        studentId: pendingQrStudent.id,
        status: "H",
        scanMethod: "qr",
        notes: combinedNotes,
        dateStr: todayStr,
      });
      toast({
        title: `Absen ${pendingQrStudent.full_name} ${scanMode} sudah tercatat`,
        description: `${choiceLabel} • ${jam} oleh ${teacherName}.`,
      });
      setPendingQrStudent(null);
    } catch (err) {
      toast({
        title: "Gagal menyimpan absen QR",
        description: err instanceof Error ? err.message : "Terjadi kesalahan.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const startScanner = async () => {
    try {
      const scanner = new Html5Qrcode("qr-reader-region");
      scannerRef.current = scanner;
      setScanning(true);
      await scanner.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (text) => {
          handleQrDecoded(text);
        },
        () => {}
      );
    } catch (err) {
      setScanning(false);
      toast({
        title: "Kamera belakang tidak dapat dibuka",
        description: err instanceof Error ? err.message : "Izinkan akses kamera.",
        variant: "destructive",
      });
    }
  };

  const stopScanner = async () => {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
        scannerRef.current.clear();
      } catch {
        // Ignore stop errors
      }
      scannerRef.current = null;
    }
    setScanning(false);
  };

  useEffect(() => {
    return () => {
      stopScanner();
    };
  }, []);

  const handleCloseDayAlpa = async () => {
    const missing = students.filter((s) => !dailyMap[s.id]);
    if (missing.length === 0) {
      toast({ title: "Semua murid sudah memiliki status kehadiran hari ini." });
      return;
    }
    if (
      !window.confirm(
        `Tandai ${missing.length} murid yang belum hadir pada ${selectedDate} sebagai Alpa (A)?`
      )
    ) {
      return;
    }
    setSaving(true);
    try {
      const { data: rpcCount, error: rpcErr } = await (supabase as unknown as {
        rpc: (
          fn: string,
          args: { p_date: string }
        ) => Promise<{ data: number | null; error: Error | null }>;
      }).rpc("finalize_daily_absent_students", { p_date: selectedDate });

      if (rpcErr) {
        for (const s of missing) {
          await upsertAttendance({
            studentId: s.id,
            status: "A",
            scanMethod: "auto_close",
            notes: "Tidak ada keterangan hingga batas akhir hari",
          });
        }
      } else {
        queryClient.invalidateQueries({ queryKey: ["student-attendance-daily", selectedDate] });
        queryClient.invalidateQueries({ queryKey: ["student-attendance-recap"] });
      }
      toast({
        title: "Rekap Akhir Hari Selesai",
        description: `${rpcCount ?? missing.length} murid ditandai Alpa (A) oleh ${teacherName}.`,
      });
    } catch (err) {
      toast({
        title: "Gagal menutup absen",
        description: err instanceof Error ? err.message : "Terjadi kesalahan.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleAcknowledgeLeave = async (rowId: string) => {
    try {
      const { error } = await (supabase as unknown as {
        from: (t: string) => {
          update: (v: unknown) => {
            eq: (k: string, val: string) => Promise<{ error: Error | null }>;
          };
        };
      })
        .from("student_attendance")
        .update({
          acknowledged_by: user?.id ?? null,
          acknowledged_at: new Date().toISOString(),
        })
        .eq("id", rowId);
      if (error) throw error;
      queryClient.invalidateQueries({ queryKey: ["student-attendance-daily", selectedDate] });
      toast({ title: "Info izin/sakit dikonfirmasi" });
    } catch (err) {
      toast({
        title: "Gagal mengonfirmasi",
        description: err instanceof Error ? err.message : "Terjadi kesalahan.",
        variant: "destructive",
      });
    }
  };

  const handleSaveManualLeave = async () => {
    if (!leaveStudentId) {
      toast({ title: "Pilih siswa terlebih dahulu", variant: "destructive" });
      return;
    }
    const sDate = new Date(`${leaveStartDate}T00:00:00`);
    const eDate = new Date(`${leaveEndDate}T00:00:00`);
    if (Number.isNaN(sDate.getTime()) || Number.isNaN(eDate.getTime()) || eDate < sDate) {
      toast({ title: "Rentang tanggal tidak valid", variant: "destructive" });
      return;
    }
    const dates: string[] = [];
    const cur = new Date(sDate);
    while (cur <= eDate && dates.length < 31) {
      dates.push(cur.toISOString().slice(0, 10));
      cur.setDate(cur.getDate() + 1);
    }

    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const rows = dates.map((d) => ({
        student_id: leaveStudentId,
        term_id: activeTerm?.id ?? null,
        attendance_date: d,
        status: leaveStatus,
        check_in_at: leaveStatus === "H" ? nowIso : null,
        scan_method: "manual",
        source: leaveSource,
        submitted_by: user?.id ?? null,
        recorded_by: user?.id ?? null,
        recorded_by_name: teacherName,
        notes: leaveNotes.trim() || null,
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
      queryClient.invalidateQueries({ queryKey: ["student-attendance-daily", selectedDate] });
      queryClient.invalidateQueries({ queryKey: ["student-attendance-recap"] });
      setLeaveNotes("");
      setShowManualLeaveForm(false);
      toast({ title: "Data izin/sakit/kehadiran berhasil disimpan" });
    } catch (err) {
      toast({
        title: "Gagal menyimpan",
        description: err instanceof Error ? err.message : "Terjadi kesalahan.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  // Compute recap per student
  const recapByStudent = students.map((s) => {
    const rows = recapRecords.filter((r) => r.student_id === s.id);
    const H = rows.filter((r) => r.status === "H").length;
    const S = rows.filter((r) => r.status === "S").length;
    const I = rows.filter((r) => r.status === "I").length;
    const A = rows.filter((r) => r.status === "A").length;
    const total = H + S + I + A;
    const pct = total > 0 ? Math.round((H / total) * 100) : 0;
    return { student: s, H, S, I, A, pct };
  });

  const handleExportCsv = () => {
    const header = "Nama Murid,NIS,Hadir (H),Sakit (S),Izin (I),Alpa (A),Persentase (%)\n";
    const lines = recapByStudent
      .map(
        (r) =>
          `"${r.student.full_name}","${r.student.nis || "-"}",${r.H},${r.S},${r.I},${r.A},${r.pct}`
      )
      .join("\n");
    const blob = new Blob([header + lines], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rekap-absensi-${recapMode === "month" ? selectedMonth : "semester"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <BilingualHeading
        idText="Absensi Murid (QR & Harian)"
        enText="Student QR & Daily Attendance"
        subtitleId="Scan QR ID Card murid, input izin/sakit, dan rekap otomatis ke rapor"
        subtitleEn="Scan student ID card QR, record leave/sick notes, and sync to report cards"
      />

      <Tabs defaultValue="scan">
        <TabsList className="rounded-xl">
          <TabsTrigger value="scan">Scan QR Murid</TabsTrigger>
          <TabsTrigger value="daily">Daftar Harian</TabsTrigger>
          <TabsTrigger value="recap">Rekap Bulanan &amp; Semester</TabsTrigger>
        </TabsList>

        {/* TAB 1: QR SCANNER */}
        <TabsContent value="scan" className="mt-4">
          <Card className="montessori-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <QrCode className="h-4 w-4 text-teal-600" />
                Pemindai QR ID Card Murid (Kamera Belakang)
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap justify-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={scanMode === "masuk" ? "default" : "outline"}
                  onClick={() => setScanMode("masuk")}
                  className="rounded-xl"
                >
                  QR Masuk (Pagi)
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={scanMode === "pulang" ? "default" : "outline"}
                  onClick={() => setScanMode("pulang")}
                  className="rounded-xl"
                >
                  QR Pulang (Siang)
                </Button>
              </div>
              <div
                id="qr-reader-region"
                className="w-full max-w-md mx-auto rounded-2xl overflow-hidden bg-slate-900 min-h-[260px] flex items-center justify-center text-slate-400 text-xs"
              >
                {!scanning && "Klik tombol di bawah untuk mengaktifkan kamera"}
              </div>
              <div className="flex justify-center gap-2">
                {!scanning ? (
                  <Button
                    type="button"
                    onClick={startScanner}
                    className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white"
                  >
                    <QrCode className="h-4 w-4 mr-1.5" />
                    Mulai Scan QR
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={stopScanner}
                    className="rounded-xl"
                  >
                    Hentikan Kamera
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: DAILY LIST */}
        <TabsContent value="daily" className="mt-4 space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-1">
              <Label className="text-xs text-slate-500">Tanggal</Label>
              <Input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="rounded-xl bg-white w-44"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowManualLeaveForm((v) => !v)}
                className="rounded-xl border-teal-300 text-teal-800 hover:bg-teal-50 text-xs"
              >
                {showManualLeaveForm ? "Tutup Form Izin/Sakit" : "+ Input Izin / Sakit / Alpa"}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={handleCloseDayAlpa}
                className="rounded-xl border-red-200 text-red-700 hover:bg-red-50 text-xs"
              >
                <ShieldAlert className="h-4 w-4 mr-1.5" />
                Rekap Akhir Hari (Tandai Belum Absen = Alpa)
              </Button>
            </div>
          </div>

          {/* Incoming Parent Leave / Sick Notices */}
          {(() => {
            const incomingNotices = dailyRecords.filter(
              (r) => r.status === "S" || r.status === "I"
            );
            if (incomingNotices.length === 0) return null;
            return (
              <Card className="border-amber-200 bg-amber-50/40">
                <CardContent className="p-4 space-y-2.5">
                  <p className="text-xs font-bold text-amber-900">
                    Info Izin / Sakit Masuk ({incomingNotices.length})
                  </p>
                  <div className="space-y-2">
                    {incomingNotices.map((r) => {
                      const st = students.find((s) => s.id === r.student_id);
                      const srcLabel =
                        r.source === "parent_app"
                          ? "Aplikasi Ortu"
                          : r.source === "whatsapp"
                          ? "Info WA"
                          : "Input Guru";
                      return (
                        <div
                          key={r.id}
                          className="rounded-xl bg-white border border-amber-200/80 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div className="space-y-0.5 text-xs">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold text-slate-900">
                                {st?.full_name || "Murid"}
                              </span>
                              <Badge variant="outline" className="text-[10px] bg-amber-50 text-amber-800 border-amber-200">
                                {r.status === "S" ? "Sakit" : "Izin"}
                              </Badge>
                              <Badge variant="outline" className="text-[10px] bg-slate-50 text-slate-600">
                                {srcLabel}
                              </Badge>
                            </div>
                            <p className="text-slate-600">{r.notes || "—"}</p>
                          </div>
                          {r.acknowledged_at ? (
                            <span className="text-[11px] font-semibold text-teal-700 shrink-0">
                              ✓ Sudah Dikonfirmasi
                            </span>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => void handleAcknowledgeLeave(r.id)}
                              className="h-7 rounded-lg text-[11px] border-teal-300 text-teal-800 hover:bg-teal-50 shrink-0"
                            >
                              Konfirmasi / Tandai Dibaca
                            </Button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            );
          })()}

          {/* Manual Leave / WA Input Card */}
          {showManualLeaveForm && (
            <Card className="border-teal-200 bg-teal-50/30">
              <CardContent className="p-4 space-y-3">
                <p className="text-xs font-bold text-teal-900">
                  Input Izin / Sakit / Keterangan (WA / Telepon / Langsung)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Siswa</Label>
                    <select
                      value={leaveStudentId}
                      onChange={(e) => setLeaveStudentId(e.target.value)}
                      className="h-9 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-xs"
                    >
                      <option value="">Pilih siswa...</option>
                      {students.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.full_name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Tanggal Mulai</Label>
                    <Input
                      type="date"
                      value={leaveStartDate}
                      onChange={(e) => {
                        setLeaveStartDate(e.target.value);
                        if (e.target.value > leaveEndDate) setLeaveEndDate(e.target.value);
                      }}
                      className="h-9 rounded-xl bg-white text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Tanggal Selesai</Label>
                    <Input
                      type="date"
                      value={leaveEndDate}
                      min={leaveStartDate}
                      onChange={(e) => setLeaveEndDate(e.target.value)}
                      className="h-9 rounded-xl bg-white text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Status &amp; Sumber</Label>
                    <div className="flex gap-1.5">
                      <select
                        value={leaveStatus}
                        onChange={(e) => setLeaveStatus(e.target.value as AttStatus)}
                        className="h-9 flex-1 rounded-xl border border-slate-200 bg-white px-2 text-xs"
                      >
                        <option value="S">Sakit</option>
                        <option value="I">Izin</option>
                        <option value="A">Alpa</option>
                        <option value="H">Hadir</option>
                      </select>
                      <select
                        value={leaveSource}
                        onChange={(e) =>
                          setLeaveSource(e.target.value as "whatsapp" | "teacher_manual")
                        }
                        className="h-9 flex-1 rounded-xl border border-slate-200 bg-white px-2 text-xs"
                      >
                        <option value="whatsapp">Info Ortu via WA</option>
                        <option value="teacher_manual">Langsung / Guru</option>
                      </select>
                    </div>
                  </div>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Keterangan</Label>
                  <Input
                    value={leaveNotes}
                    onChange={(e) => setLeaveNotes(e.target.value)}
                    placeholder="Contoh: Info Bunda via WA: ananda demam"
                    className="h-9 rounded-xl bg-white text-xs"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setShowManualLeaveForm(false)}
                    className="rounded-xl text-xs"
                  >
                    Batal
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={saving}
                    onClick={() => void handleSaveManualLeave()}
                    className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs"
                  >
                    Simpan Keterangan
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          <Card className="montessori-card">
            <CardContent className="p-4 sm:p-5 divide-y divide-slate-100">
              {students.map((s) => {
                const rec = dailyMap[s.id];
                const jam = rec?.check_in_at
                  ? new Date(rec.check_in_at).toLocaleTimeString("id-ID", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })
                  : null;
                return (
                  <div
                    key={s.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <p className="font-semibold text-sm text-slate-900">{s.full_name}</p>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span>NIS: {s.nis || "-"}</span>
                        {rec && (
                          <Badge
                            variant="outline"
                            className="text-[10px] bg-slate-50 text-slate-700 border-slate-200"
                          >
                            Oleh: {rec.recorded_by_name || "Guru"}
                            {jam ? ` • ${jam}` : ""}
                          </Badge>
                        )}
                        {rec?.notes && (
                          <span className="text-[11px] italic text-slate-600">
                            &ldquo;{rec.notes}&rdquo;
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {(["H", "I", "S", "A"] as AttStatus[]).map((code) => {
                        const active = rec?.status === code;
                        return (
                          <Button
                            key={code}
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={async () => {
                              if (code === "I" || code === "S") {
                                setNoteModal({
                                  studentId: s.id,
                                  studentName: s.full_name,
                                  status: code,
                                  notes: rec?.notes ?? "",
                                });
                                return;
                              }
                              try {
                                await upsertAttendance({
                                  studentId: s.id,
                                  status: code,
                                  scanMethod: "manual",
                                });
                                toast({ title: `${s.full_name}: ${code}` });
                              } catch (err) {
                                toast({
                                  title: "Gagal menyimpan",
                                  description: err instanceof Error ? err.message : "Error",
                                  variant: "destructive",
                                });
                              }
                            }}
                            className={`w-10 h-9 rounded-xl font-bold text-xs ${
                              active
                                ? code === "H"
                                  ? "bg-teal-600 text-white border-teal-600"
                                  : code === "S"
                                  ? "bg-amber-500 text-white border-amber-500"
                                  : code === "I"
                                  ? "bg-blue-600 text-white border-blue-600"
                                  : "bg-red-600 text-white border-red-600"
                                : "bg-white text-slate-700 border-slate-200"
                            }`}
                          >
                            {code}
                          </Button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: RECAP */}
        <TabsContent value="recap" className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant={recapMode === "month" ? "default" : "outline"}
                onClick={() => setRecapMode("month")}
                className="rounded-xl"
              >
                Bulanan
              </Button>
              <Button
                type="button"
                size="sm"
                variant={recapMode === "term" ? "default" : "outline"}
                onClick={() => setRecapMode("term")}
                className="rounded-xl"
              >
                Semester ({activeTerm?.title || "Aktif"})
              </Button>
              {recapMode === "month" && (
                <Input
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="rounded-xl bg-white w-40 h-9"
                />
              )}
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportCsv}
              className="rounded-xl"
            >
              <Download className="h-4 w-4 mr-1.5" />
              Export CSV
            </Button>
          </div>

          <Card className="montessori-card overflow-x-auto">
            <table className="w-full text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left">
                  <th className="p-3 font-semibold">Nama Murid</th>
                  <th className="p-3 text-center font-semibold text-teal-700">H</th>
                  <th className="p-3 text-center font-semibold text-amber-700">S</th>
                  <th className="p-3 text-center font-semibold text-blue-700">I</th>
                  <th className="p-3 text-center font-semibold text-red-700">A</th>
                  <th className="p-3 text-right font-semibold">Kehadiran</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recapByStudent.map((r) => (
                  <tr key={r.student.id}>
                    <td className="p-3 font-medium text-slate-900">{r.student.full_name}</td>
                    <td className="p-3 text-center font-bold text-teal-700">{r.H}</td>
                    <td className="p-3 text-center">{r.S}</td>
                    <td className="p-3 text-center">{r.I}</td>
                    <td className="p-3 text-center">{r.A}</td>
                    <td className="p-3 text-right font-semibold">{r.pct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Modal Pilihan Pengantar / Penjemput setelah Scan QR */}
      <Dialog
        open={Boolean(pendingQrStudent)}
        onOpenChange={(o) => !o && setPendingQrStudent(null)}
      >
        <DialogContent className="rounded-2xl max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-base">
              {scanMode === "masuk" ? "Absen Masuk" : "Absen Pulang"} —{" "}
              {pendingQrStudent?.full_name}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2 py-1">
            {(scanMode === "masuk"
              ? [
                  { code: "A", label: "Diantar Orang Tua" },
                  { code: "B", label: "Diantar Saudara / Family" },
                  { code: "C", label: "Diantar Ojek" },
                ]
              : [
                  { code: "A", label: "Dijemput Orang Tua" },
                  { code: "B", label: "Dijemput Saudara / Family" },
                  { code: "C", label: "Dijemput Ojek" },
                ]
            ).map((opt) => (
              <Button
                key={opt.code}
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => handleConfirmQrChoice(opt.label)}
                className="w-full justify-start rounded-xl h-11 text-sm font-medium border-teal-200 hover:bg-teal-50"
              >
                <span className="w-6 h-6 rounded-lg bg-teal-600 text-white text-xs font-bold flex items-center justify-center mr-3">
                  {opt.code}
                </span>
                {opt.label}
              </Button>
            ))}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setPendingQrStudent(null)}
              className="rounded-xl"
            >
              Batal
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal for Izin / Sakit Notes */}
      <Dialog open={Boolean(noteModal)} onOpenChange={(o) => !o && setNoteModal(null)}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-teal-600" />
              Keterangan {noteModal?.status === "S" ? "Sakit (S)" : "Izin (I)"} —{" "}
              {noteModal?.studentName}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label className="text-xs">Catatan / Keterangan Orang Tua</Label>
            <Textarea
              rows={3}
              value={noteModal?.notes ?? ""}
              onChange={(e) =>
                setNoteModal((prev) => (prev ? { ...prev, notes: e.target.value } : null))
              }
              placeholder="Contoh: Demam sejak semalam / Ada keperluan keluarga"
              className="rounded-xl"
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setNoteModal(null)}
              className="rounded-xl"
            >
              Batal
            </Button>
            <Button
              type="button"
              disabled={saving}
              onClick={async () => {
                if (!noteModal) return;
                setSaving(true);
                try {
                  await upsertAttendance({
                    studentId: noteModal.studentId,
                    status: noteModal.status,
                    scanMethod: "manual",
                    notes: noteModal.notes,
                  });
                  toast({ title: `${noteModal.studentName}: ${noteModal.status} tersimpan` });
                  setNoteModal(null);
                } catch (err) {
                  toast({
                    title: "Gagal menyimpan",
                    description: err instanceof Error ? err.message : "Error",
                    variant: "destructive",
                  });
                } finally {
                  setSaving(false);
                }
              }}
              className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white"
            >
              {saving && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
              Simpan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
