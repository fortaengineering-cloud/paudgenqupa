import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Award,
  CalendarDays,
  CheckSquare,
  Download,
  Edit2,
  Loader2,
  Plus,
  Printer,
  Save,
  Search,
  Trash2,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  buildStatusSummary,
  calcTotalKegiatanPoin,
  formatPoin,
  WALI_STATUS_META,
  type WaliPresensiStatus,
} from "@/lib/kegiatanWaliPoints";
import {
  buildFormAbsensiManualHtml,
  buildPresensiKegiatanHtml,
  buildRekapSemesterWaliHtml,
  openPrintWindow,
} from "@/components/reports/PrintRekapKegiatanWali";

interface KegiatanWali {
  id: string;
  judul: string;
  kategori: string | null;
  deskripsi: string | null;
  tanggal: string;
  waktu_mulai: string | null;
  waktu_selesai: string | null;
  lokasi: string | null;
  semester: string | null;
  tahun_ajaran: string | null;
  is_point_enabled: boolean;
  is_online_available: boolean;
  is_presensi_open: boolean;
  created_at: string;
}

interface PresensiWali {
  id: string;
  kegiatan_id: string;
  orangtua_id: string;
  status_ayah: WaliPresensiStatus;
  status_ibu: WaliPresensiStatus;
  status_kehadiran: string | null;
  poin: number;
  catatan: string | null;
  waktu_presensi: string;
}

interface FamilyGroup {
  guardianId: string;
  parentNames: string;
  studentNames: string;
  classId: string;
  className: string;
}

const KATEGORI_OPTIONS = [
  "Kajian Wali Murid",
  "Parenting",
  "Rapat Wali",
  "Kerja Bakti",
  "Lainnya",
];

export default function AdminKegiatanWaliPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState("jadwal");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<KegiatanWali | null>(null);
  const [form, setForm] = useState({
    judul: "",
    kategori: "Kajian Wali Murid",
    deskripsi: "",
    tanggal: new Date().toISOString().slice(0, 10),
    waktu_mulai: "08:00",
    waktu_selesai: "10:00",
    lokasi: "Aula TK/PAUD Tunas GenQuPa",
    semester: "Ganjil",
    tahun_ajaran: "2026/2027",
    is_point_enabled: true,
    is_online_available: false,
    is_presensi_open: true,
  });

  // Tab 2 state
  const [selectedEventId, setSelectedEventId] = useState("");
  const [selectedClassId, setSelectedClassId] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [manualMode, setManualMode] = useState(false);
  const [manualDrafts, setManualDrafts] = useState<
    Record<
      string,
      { status_ayah: WaliPresensiStatus; status_ibu: WaliPresensiStatus; catatan: string }
    >
  >({});

  // Tab 3 state
  const [filterTahun, setFilterTahun] = useState("2026/2027");
  const [filterSemester, setFilterSemester] = useState("all");

  const { data: kegiatanList = [], isLoading: loadingKegiatan } = useQuery({
    queryKey: ["kegiatan-wali"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("kegiatan_wali")
        .select("*")
        .order("tanggal", { ascending: false });
      if (error) throw error;
      return (data ?? []) as KegiatanWali[];
    },
  });

  const { data: allPresensi = [] } = useQuery({
    queryKey: ["presensi-kegiatan-wali-all"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("presensi_kegiatan_wali")
        .select("*");
      if (error) throw error;
      return (data ?? []) as PresensiWali[];
    },
  });

  const { data: directoryData } = useQuery({
    queryKey: ["kegiatan-wali-directory"],
    queryFn: async () => {
      const [classesRes, studentsRes, enrollRes, sgRes, gRes] = await Promise.all([
        supabase.from("classes").select("id, name").order("name", { ascending: true }),
        supabase
          .from("students")
          .select("id, full_name, status")
          .eq("status", "active")
          .order("full_name", { ascending: true }),
        supabase.from("enrollments").select("student_id, class_id").eq("status", "active"),
        supabase.from("student_guardians").select("student_id, guardian_id, is_primary"),
        supabase.from("guardians").select("id, full_name, relation"),
      ]);

      const classes = (classesRes.data ?? []) as Array<{ id: string; name: string }>;
      const classMap = new Map(classes.map((c) => [c.id, c.name]));
      const enrollMap = new Map(
        (enrollRes.data ?? []).map((e) => [e.student_id, e.class_id])
      );
      const guardianMap = new Map((gRes.data ?? []).map((g) => [g.id, g]));

      const studentToGuardians = new Map<string, string[]>();
      for (const link of sgRes.data ?? []) {
        const arr = studentToGuardians.get(link.student_id) ?? [];
        if (link.is_primary) arr.unshift(link.guardian_id);
        else arr.push(link.guardian_id);
        studentToGuardians.set(link.student_id, arr);
      }

      const familiesByGuardian = new Map<string, FamilyGroup>();
      for (const st of studentsRes.data ?? []) {
        const gIds = studentToGuardians.get(st.id) ?? [];
        if (gIds.length === 0) continue;
        const primaryGId = gIds[0];
        const parentNames = gIds
          .map((gid) => guardianMap.get(gid)?.full_name)
          .filter(Boolean)
          .join(" / ");
        const clsId = enrollMap.get(st.id) ?? "";
        const clsName = classMap.get(clsId) ?? "-";
        const existing = familiesByGuardian.get(primaryGId);
        if (existing) {
          existing.studentNames = `${existing.studentNames}, ${st.full_name}`;
        } else {
          familiesByGuardian.set(primaryGId, {
            guardianId: primaryGId,
            parentNames: parentNames || "-",
            studentNames: st.full_name,
            classId: clsId,
            className: clsName,
          });
        }
      }

      return {
        classes,
        families: Array.from(familiesByGuardian.values()).sort((a, b) =>
          a.studentNames.localeCompare(b.studentNames)
        ),
      };
    },
  });

  const activeEvent = useMemo(() => {
    if (kegiatanList.length === 0) return null;
    return kegiatanList.find((k) => k.id === selectedEventId) ?? kegiatanList[0];
  }, [kegiatanList, selectedEventId]);

  const openCreateModal = () => {
    setEditing(null);
    setForm({
      judul: "",
      kategori: "Kajian Wali Murid",
      deskripsi: "",
      tanggal: new Date().toISOString().slice(0, 10),
      waktu_mulai: "08:00",
      waktu_selesai: "10:00",
      lokasi: "Aula TK/PAUD Tunas GenQuPa",
      semester: "Ganjil",
      tahun_ajaran: "2026/2027",
      is_point_enabled: true,
      is_online_available: false,
      is_presensi_open: true,
    });
    setModalOpen(true);
  };

  const openEditModal = (item: KegiatanWali) => {
    setEditing(item);
    setForm({
      judul: item.judul,
      kategori: item.kategori || "Kajian Wali Murid",
      deskripsi: item.deskripsi || "",
      tanggal: item.tanggal,
      waktu_mulai: item.waktu_mulai?.slice(0, 5) || "08:00",
      waktu_selesai: item.waktu_selesai?.slice(0, 5) || "10:00",
      lokasi: item.lokasi || "",
      semester: item.semester || "Ganjil",
      tahun_ajaran: item.tahun_ajaran || "2026/2027",
      is_point_enabled: item.is_point_enabled,
      is_online_available: item.is_online_available,
      is_presensi_open: item.is_presensi_open,
    });
    setModalOpen(true);
  };

  const recalculateEventPoints = async (kegiatan: {
    id: string;
    is_point_enabled: boolean;
    is_online_available: boolean;
  }) => {
    const rows = allPresensi.filter((p) => p.kegiatan_id === kegiatan.id);
    if (rows.length === 0) return;
    await Promise.all(
      rows.map(async (r) => {
        const nextPoin = calcTotalKegiatanPoin(
          r.status_ayah,
          r.status_ibu,
          kegiatan.is_point_enabled,
          kegiatan.is_online_available
        );
        const { error } = await supabase
          .from("presensi_kegiatan_wali")
          .update({ poin: nextPoin })
          .eq("id", r.id);
        if (error) throw error;
      })
    );
  };

  const saveKegiatanMutation = useMutation({
    mutationFn: async () => {
      if (!form.judul.trim()) throw new Error("Judul kegiatan wajib diisi.");
      const payload = {
        judul: form.judul.trim(),
        kategori: form.kategori,
        deskripsi: form.deskripsi.trim() || null,
        tanggal: form.tanggal,
        waktu_mulai: form.waktu_mulai || null,
        waktu_selesai: form.waktu_selesai || null,
        lokasi: form.lokasi.trim() || null,
        semester: form.semester,
        tahun_ajaran: form.tahun_ajaran.trim() || "2026/2027",
        is_point_enabled: form.is_point_enabled,
        is_online_available: form.is_online_available,
        is_presensi_open: form.is_presensi_open,
      };
      if (editing) {
        const { error } = await supabase
          .from("kegiatan_wali")
          .update(payload)
          .eq("id", editing.id);
        if (error) throw error;
        if (
          editing.is_point_enabled !== form.is_point_enabled ||
          editing.is_online_available !== form.is_online_available
        ) {
          await recalculateEventPoints({
            id: editing.id,
            is_point_enabled: form.is_point_enabled,
            is_online_available: form.is_online_available,
          });
        }
      } else {
        const { error } = await supabase.from("kegiatan_wali").insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["kegiatan-wali"] });
      queryClient.invalidateQueries({ queryKey: ["presensi-kegiatan-wali-all"] });
      setModalOpen(false);
      toast({ title: "Jadwal kegiatan tersimpan" });
    },
    onError: (e: Error) => {
      toast({ title: "Gagal menyimpan", description: e.message, variant: "destructive" });
    },
  });

  const togglePointMutation = useMutation({
    mutationFn: async (item: KegiatanWali) => {
      const nextVal = !item.is_point_enabled;
      const { error } = await supabase
        .from("kegiatan_wali")
        .update({ is_point_enabled: nextVal })
        .eq("id", item.id);
      if (error) throw error;
      await recalculateEventPoints({
        id: item.id,
        is_point_enabled: nextVal,
        is_online_available: item.is_online_available,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["kegiatan-wali"] });
      queryClient.invalidateQueries({ queryKey: ["presensi-kegiatan-wali-all"] });
      toast({ title: "Status poin & rekap diperbarui" });
    },
  });

  const deleteKegiatanMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("kegiatan_wali").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["kegiatan-wali"] });
      queryClient.invalidateQueries({ queryKey: ["presensi-kegiatan-wali-all"] });
      toast({ title: "Kegiatan dihapus" });
    },
  });

  // Tab 2 filtered families & event presensi
  const eventPresensi = useMemo(() => {
    if (!activeEvent) return [];
    return allPresensi.filter((p) => p.kegiatan_id === activeEvent.id);
  }, [allPresensi, activeEvent]);

  const eventPresensiMap = useMemo(
    () => new Map(eventPresensi.map((p) => [p.orangtua_id, p])),
    [eventPresensi]
  );

  const filteredFamilies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (directoryData?.families ?? []).filter((f) => {
      if (selectedClassId !== "all" && f.classId !== selectedClassId) return false;
      if (!q) return true;
      return (
        f.studentNames.toLowerCase().includes(q) ||
        f.parentNames.toLowerCase().includes(q) ||
        f.className.toLowerCase().includes(q)
      );
    });
  }, [directoryData?.families, selectedClassId, searchQuery]);

  const tab2Summary = useMemo(() => {
    let hadir = 0;
    let online = 0;
    let udzur = 0;
    for (const p of eventPresensi) {
      if (p.status_ayah === "hadir") hadir += 1;
      if (p.status_ibu === "hadir") hadir += 1;
      if (p.status_ayah === "hadir_online") online += 1;
      if (p.status_ibu === "hadir_online") online += 1;
      if (p.status_ayah === "udzur") udzur += 1;
      if (p.status_ibu === "udzur") udzur += 1;
    }
    return { total: eventPresensi.length, hadir, online, udzur };
  }, [eventPresensi]);

  const enterManualMode = () => {
    const init: typeof manualDrafts = {};
    for (const f of directoryData?.families ?? []) {
      const existing = eventPresensiMap.get(f.guardianId);
      init[f.guardianId] = {
        status_ayah: existing?.status_ayah ?? "tidak_hadir",
        status_ibu: existing?.status_ibu ?? "tidak_hadir",
        catatan: existing?.catatan ?? "",
      };
    }
    setManualDrafts(init);
    setManualMode(true);
  };

  const saveManualRecapMutation = useMutation({
    mutationFn: async () => {
      if (!activeEvent) return;
      const toUpsert: Array<{
        kegiatan_id: string;
        orangtua_id: string;
        status_ayah: WaliPresensiStatus;
        status_ibu: WaliPresensiStatus;
        status_kehadiran: string;
        poin: number;
        catatan: string | null;
        waktu_presensi: string;
      }> = [];
      const toDeleteIds: string[] = [];
      const nowIso = new Date().toISOString();

      for (const [guardianId, draft] of Object.entries(manualDrafts)) {
        if (draft.status_ayah === "tidak_hadir" && draft.status_ibu === "tidak_hadir") {
          const existing = eventPresensiMap.get(guardianId);
          if (existing) toDeleteIds.push(existing.id);
          continue;
        }
        toUpsert.push({
          kegiatan_id: activeEvent.id,
          orangtua_id: guardianId,
          status_ayah: draft.status_ayah,
          status_ibu: draft.status_ibu,
          status_kehadiran: buildStatusSummary(draft.status_ayah, draft.status_ibu),
          poin: calcTotalKegiatanPoin(
            draft.status_ayah,
            draft.status_ibu,
            activeEvent.is_point_enabled,
            activeEvent.is_online_available
          ),
          catatan: draft.catatan.trim() || null,
          waktu_presensi: nowIso,
        });
      }

      if (toUpsert.length > 0) {
        const { error } = await supabase
          .from("presensi_kegiatan_wali")
          .upsert(toUpsert, { onConflict: "kegiatan_id,orangtua_id" });
        if (error) throw error;
      }
      if (toDeleteIds.length > 0) {
        const { error } = await supabase
          .from("presensi_kegiatan_wali")
          .delete()
          .in("id", toDeleteIds);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["presensi-kegiatan-wali-all"] });
      setManualMode(false);
      toast({ title: "Rekap presensi manual tersimpan" });
    },
    onError: (e: Error) => {
      toast({ title: "Gagal menyimpan rekap", description: e.message, variant: "destructive" });
    },
  });

  // Tab 3 Ranking
  const rankingRows = useMemo(() => {
    const pointEventIds = new Set(
      kegiatanList
        .filter((k) => {
          if (!k.is_point_enabled) return false;
          if (filterTahun && k.tahun_ajaran && k.tahun_ajaran !== filterTahun) return false;
          if (filterSemester !== "all" && k.semester !== filterSemester) return false;
          return true;
        })
        .map((k) => k.id)
    );

    const familyMap = new Map(
      (directoryData?.families ?? []).map((f) => [f.guardianId, f])
    );

    const agg = new Map<
      string,
      { hadir: number; online: number; udzur: number; totalPartisipasi: number; totalPoin: number }
    >();

    for (const p of allPresensi) {
      if (!pointEventIds.has(p.kegiatan_id)) continue;
      const cur = agg.get(p.orangtua_id) ?? {
        hadir: 0,
        online: 0,
        udzur: 0,
        totalPartisipasi: 0,
        totalPoin: 0,
      };
      if (p.status_ayah === "hadir") cur.hadir += 1;
      if (p.status_ibu === "hadir") cur.hadir += 1;
      if (p.status_ayah === "hadir_online") cur.online += 1;
      if (p.status_ibu === "hadir_online") cur.online += 1;
      if (p.status_ayah === "udzur") cur.udzur += 1;
      if (p.status_ibu === "udzur") cur.udzur += 1;
      if (p.status_ayah !== "tidak_hadir" || p.status_ibu !== "tidak_hadir") {
        cur.totalPartisipasi += 1;
      }
      cur.totalPoin += Number(p.poin) || 0;
      agg.set(p.orangtua_id, cur);
    }

    return Array.from(agg.entries())
      .map(([guardianId, stats]) => {
        const fam = familyMap.get(guardianId);
        return {
          guardianId,
          parentName: fam?.parentNames || "-",
          studentAndClass: fam ? `${fam.studentNames} (${fam.className})` : "-",
          ...stats,
        };
      })
      .sort((a, b) => {
        if (b.totalPoin !== a.totalPoin) return b.totalPoin - a.totalPoin;
        return b.totalPartisipasi - a.totalPartisipasi;
      })
      .map((row, idx) => ({ ...row, rank: idx + 1 }));
  }, [kegiatanList, allPresensi, directoryData?.families, filterTahun, filterSemester]);

  const handlePrintBlankManual = () => {
    if (!activeEvent) return;
    const kelasLabel =
      selectedClassId === "all"
        ? "Semua Kelas"
        : directoryData?.classes.find((c) => c.id === selectedClassId)?.name || "-";
    const html = buildFormAbsensiManualHtml({
      judul: activeEvent.judul,
      tanggal: new Date(`${activeEvent.tanggal}T00:00:00`).toLocaleDateString("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
      kelasLabel,
      tahunAjaran: activeEvent.tahun_ajaran || "",
      rows: filteredFamilies.map((f) => ({
        studentName: f.studentNames,
        parentNames: f.parentNames,
        className: f.className,
      })),
    });
    openPrintWindow(html);
  };

  const handlePrintEventPresensi = () => {
    if (!activeEvent) return;
    const famMap = new Map(
      (directoryData?.families ?? []).map((f) => [f.guardianId, f])
    );
    const html = buildPresensiKegiatanHtml({
      judul: activeEvent.judul,
      tanggal: new Date(`${activeEvent.tanggal}T00:00:00`).toLocaleDateString("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
      lokasi: activeEvent.lokasi || "-",
      tahunAjaran: activeEvent.tahun_ajaran || "-",
      summary: tab2Summary,
      rows: eventPresensi.map((p) => {
        const fam = famMap.get(p.orangtua_id);
        return {
          parentName: fam?.parentNames || "-",
          studentAndClass: fam ? `${fam.studentNames} (${fam.className})` : "-",
          statusAyah: p.status_ayah,
          statusIbu: p.status_ibu,
          poin: Number(p.poin) || 0,
          waktuPresensi: new Date(p.waktu_presensi).toLocaleString("id-ID", {
            day: "2-digit",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
          }),
        };
      }),
      tanggalCetak: new Date().toLocaleDateString("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
    });
    openPrintWindow(html);
  };

  const handlePrintRekapSemester = () => {
    const html = buildRekapSemesterWaliHtml({
      semester: filterSemester === "all" ? "Semua Semester" : filterSemester,
      tahunAjaran: filterTahun,
      rows: rankingRows,
      tanggalCetak: new Date().toLocaleDateString("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
    });
    openPrintWindow(html);
  };

  const handleExportCsv = () => {
    const header = [
      "Peringkat",
      "Nama Orang Tua",
      "Nama Siswa & Kelas",
      "Hadir",
      "Online",
      "Udzur",
      "Total Partisipasi",
      "Total Poin",
    ];
    const lines = [
      header.join(","),
      ...rankingRows.map((r) =>
        [
          r.rank,
          `"${r.parentName.replace(/"/g, '""')}"`,
          `"${r.studentAndClass.replace(/"/g, '""')}"`,
          r.hadir,
          r.online,
          r.udzur,
          r.totalPartisipasi,
          formatPoin(r.totalPoin).replace(",", "."),
        ].join(",")
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rekap-wali-murid-${filterTahun.replace("/", "-")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 pb-20">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <BilingualHeading
          idText="Kegiatan & Presensi Wali Murid"
          enText="Parent Events, Manual Attendance & Point Ranking"
          subtitleId="Kelola jadwal kajian, cetak form absensi F4, input rekap manual, dan peringkat wali terbaik"
          subtitleEn="Manage parent events, F4 attendance sheets, and semester point rankings"
        />
        <Button
          type="button"
          onClick={openCreateModal}
          className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white w-fit"
        >
          <Plus className="h-4 w-4 mr-1.5" />
          Tambah Kegiatan
        </Button>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <div className="w-full overflow-x-auto pb-1">
          <TabsList className="inline-flex w-max sm:w-auto h-auto p-1 bg-[#EFEAE0] rounded-2xl gap-1">
            <TabsTrigger value="jadwal" className="rounded-xl text-xs">
              1. Jadwal Kegiatan &amp; Kajian
            </TabsTrigger>
            <TabsTrigger value="presensi" className="rounded-xl text-xs">
              2. Daftar Presensi &amp; Rekap Manual
            </TabsTrigger>
            <TabsTrigger value="peringkat" className="rounded-xl text-xs">
              3. Rekap &amp; Peringkat Wali Terbaik
            </TabsTrigger>
          </TabsList>
        </div>

        {/* TAB 1: JADWAL */}
        <TabsContent value="jadwal" className="mt-4 space-y-3">
          {loadingKegiatan ? (
            <Card className="p-8 text-center text-sm text-slate-500">Memuat jadwal...</Card>
          ) : kegiatanList.length === 0 ? (
            <Card className="p-8 text-center text-sm text-slate-500">
              Belum ada kegiatan wali murid. Klik &ldquo;Tambah Kegiatan&rdquo; untuk memulai.
            </Card>
          ) : (
            kegiatanList.map((k) => (
              <Card key={k.id} className="montessori-card">
                <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="outline" className="text-[11px] bg-teal-50 text-teal-800 border-teal-200">
                        {k.kategori || "Kegiatan"}
                      </Badge>
                      <Badge
                        variant="outline"
                        className={
                          k.is_point_enabled
                            ? "text-[11px] bg-amber-50 text-amber-800 border-amber-200"
                            : "text-[11px] bg-slate-100 text-slate-600"
                        }
                      >
                        {k.is_point_enabled ? "Berpoin (0,5–4 Poin)" : "Tanpa Poin"}
                      </Badge>
                      {k.is_online_available && (
                        <Badge variant="outline" className="text-[11px] bg-blue-50 text-blue-800 border-blue-200">
                          Live Online
                        </Badge>
                      )}
                      <Badge
                        variant="outline"
                        className={
                          k.is_presensi_open
                            ? "text-[11px] bg-emerald-50 text-emerald-800 border-emerald-200"
                            : "text-[11px] bg-rose-50 text-rose-700 border-rose-200"
                        }
                      >
                        {k.is_presensi_open ? "Presensi Dibuka" : "Presensi Ditutup"}
                      </Badge>
                    </div>
                    <p className="font-bold text-slate-900">{k.judul}</p>
                    <p className="text-xs text-slate-600 flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1">
                        <CalendarDays className="h-3.5 w-3.5 text-teal-700" />
                        {new Date(`${k.tanggal}T00:00:00`).toLocaleDateString("id-ID", {
                          day: "numeric",
                          month: "long",
                          year: "numeric",
                        })}
                      </span>
                      {k.waktu_mulai && (
                        <span>
                          • {k.waktu_mulai.slice(0, 5)}–{k.waktu_selesai?.slice(0, 5) || ""}
                        </span>
                      )}
                      {k.lokasi && <span>• {k.lokasi}</span>}
                      <span>
                        • {k.semester} {k.tahun_ajaran}
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <div className="flex items-center gap-1.5 text-xs">
                      <Switch
                        checked={k.is_point_enabled}
                        onCheckedChange={() => togglePointMutation.mutate(k)}
                      />
                      <span>Poin</span>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => openEditModal(k)}
                      className="rounded-xl text-xs"
                    >
                      <Edit2 className="h-3.5 w-3.5 mr-1" />
                      Edit
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        if (window.confirm(`Hapus kegiatan "${k.judul}"?`)) {
                          deleteKegiatanMutation.mutate(k.id);
                        }
                      }}
                      className="rounded-xl text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        {/* TAB 2: DAFTAR PRESENSI & REKAP MANUAL */}
        <TabsContent value="presensi" className="mt-4 space-y-4">
          <Card className="montessori-card">
            <CardContent className="p-4 space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Pilih Kegiatan</Label>
                  <Select
                    value={activeEvent?.id || ""}
                    onValueChange={(val) => {
                      setSelectedEventId(val);
                      setManualMode(false);
                    }}
                  >
                    <SelectTrigger className="rounded-xl bg-white">
                      <SelectValue placeholder="Pilih kegiatan..." />
                    </SelectTrigger>
                    <SelectContent>
                      {kegiatanList.map((k) => (
                        <SelectItem key={k.id} value={k.id}>
                          {k.judul} ({k.tanggal})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Filter Kelas / Kelompok</Label>
                  <Select value={selectedClassId} onValueChange={setSelectedClassId}>
                    <SelectTrigger className="rounded-xl bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Semua Kelas</SelectItem>
                      {(directoryData?.classes ?? []).map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Cari Nama Siswa / Orang Tua</Label>
                  <div className="relative">
                    <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-3" />
                    <Input
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Cari nama..."
                      className="pl-8 rounded-xl bg-white"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!activeEvent}
                  onClick={handlePrintBlankManual}
                  className="rounded-xl border-slate-300 text-xs"
                >
                  <Printer className="h-3.5 w-3.5 mr-1.5" />
                  Cetak Form Absensi Manual (F4)
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={manualMode ? "default" : "outline"}
                  disabled={!activeEvent}
                  onClick={() => (manualMode ? setManualMode(false) : enterManualMode())}
                  className={
                    manualMode
                      ? "rounded-xl bg-teal-600 text-white text-xs"
                      : "rounded-xl border-teal-300 text-teal-800 hover:bg-teal-50 text-xs"
                  }
                >
                  <CheckSquare className="h-3.5 w-3.5 mr-1.5" />
                  {manualMode ? "Tutup Mode Input Manual" : "Mode Input Rekap Manual"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!activeEvent}
                  onClick={handlePrintEventPresensi}
                  className="rounded-xl border-teal-300 text-teal-800 hover:bg-teal-50 text-xs"
                >
                  <Printer className="h-3.5 w-3.5 mr-1.5" />
                  Cetak / PDF Presensi
                </Button>
              </div>
            </CardContent>
          </Card>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Card className="border-slate-200">
              <CardContent className="p-3.5">
                <p className="text-xs text-slate-600">Total Respon</p>
                <p className="text-2xl font-extrabold text-slate-900">{tab2Summary.total}</p>
              </CardContent>
            </Card>
            <Card className="border-teal-200 bg-teal-50/40">
              <CardContent className="p-3.5">
                <p className="text-xs text-teal-800">Hadir Langsung</p>
                <p className="text-2xl font-extrabold text-teal-900">{tab2Summary.hadir}</p>
              </CardContent>
            </Card>
            <Card className="border-blue-200 bg-blue-50/40">
              <CardContent className="p-3.5">
                <p className="text-xs text-blue-800">Hadir Online</p>
                <p className="text-2xl font-extrabold text-blue-900">{tab2Summary.online}</p>
              </CardContent>
            </Card>
            <Card className="border-amber-200 bg-amber-50/40">
              <CardContent className="p-3.5">
                <p className="text-xs text-amber-800">Udzur Syar&apos;i</p>
                <p className="text-2xl font-extrabold text-amber-900">{tab2Summary.udzur}</p>
              </CardContent>
            </Card>
          </div>

          {manualMode && activeEvent ? (
            <Card className="montessori-card">
              <CardHeader className="pb-2 flex flex-row items-center justify-between">
                <CardTitle className="text-sm font-bold">
                  Input Rekap Manual ({filteredFamilies.length} Keluarga)
                </CardTitle>
                <Button
                  type="button"
                  size="sm"
                  disabled={saveManualRecapMutation.isPending}
                  onClick={() => saveManualRecapMutation.mutate()}
                  className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs"
                >
                  {saveManualRecapMutation.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5 mr-1.5" />
                  )}
                  Simpan Rekap Manual
                </Button>
              </CardHeader>
              <CardContent className="divide-y divide-slate-100">
                {filteredFamilies.map((f, idx) => {
                  const d = manualDrafts[f.guardianId] ?? {
                    status_ayah: "tidak_hadir" as WaliPresensiStatus,
                    status_ibu: "tidak_hadir" as WaliPresensiStatus,
                    catatan: "",
                  };
                  const livePoin = calcTotalKegiatanPoin(
                    d.status_ayah,
                    d.status_ibu,
                    activeEvent.is_point_enabled,
                    activeEvent.is_online_available
                  );
                  const needsNote =
                    d.status_ayah === "udzur" ||
                    d.status_ibu === "udzur" ||
                    d.status_ayah === "hadir_online" ||
                    d.status_ibu === "hadir_online";
                  return (
                    <div key={f.guardianId} className="py-3 space-y-2">
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
                        <div className="text-xs">
                          <span className="font-bold text-slate-900">
                            {idx + 1}. {f.studentNames}
                          </span>{" "}
                          <span className="text-teal-700 font-medium">({f.className})</span>
                          <p className="text-slate-500">Ortu: {f.parentNames}</p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <div className="flex items-center gap-1 text-xs">
                            <span className="font-semibold text-slate-600">Ayah:</span>
                            <select
                              value={d.status_ayah}
                              onChange={(e) =>
                                setManualDrafts((prev) => ({
                                  ...prev,
                                  [f.guardianId]: {
                                    ...d,
                                    status_ayah: e.target.value as WaliPresensiStatus,
                                  },
                                }))
                              }
                              className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs"
                            >
                              <option value="tidak_hadir">Tidak Hadir</option>
                              <option value="udzur">Udzur 0,5</option>
                              {activeEvent.is_online_available && (
                                <option value="hadir_online">Online 1</option>
                              )}
                              <option value="hadir">Hadir 2</option>
                            </select>
                          </div>

                          <div className="flex items-center gap-1 text-xs">
                            <span className="font-semibold text-slate-600">Ibu:</span>
                            <select
                              value={d.status_ibu}
                              onChange={(e) =>
                                setManualDrafts((prev) => ({
                                  ...prev,
                                  [f.guardianId]: {
                                    ...d,
                                    status_ibu: e.target.value as WaliPresensiStatus,
                                  },
                                }))
                              }
                              className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs"
                            >
                              <option value="tidak_hadir">Tidak Hadir</option>
                              <option value="udzur">Udzur 0,5</option>
                              {activeEvent.is_online_available && (
                                <option value="hadir_online">Online 1</option>
                              )}
                              <option value="hadir">Hadir 2</option>
                            </select>
                          </div>

                          <Badge variant="outline" className="bg-teal-50 text-teal-800 border-teal-200">
                            {formatPoin(livePoin)} Poin
                          </Badge>
                        </div>
                      </div>

                      {needsNote && (
                        <Input
                          value={d.catatan}
                          onChange={(e) =>
                            setManualDrafts((prev) => ({
                              ...prev,
                              [f.guardianId]: { ...d, catatan: e.target.value },
                            }))
                          }
                          placeholder="Catatan udzur / alasan online..."
                          className="h-8 rounded-lg bg-white text-xs"
                        />
                      )}
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          ) : (
            <Card className="montessori-card">
              <CardContent className="p-4 overflow-x-auto">
                {eventPresensi.length === 0 ? (
                  <p className="text-sm text-slate-500 py-6 text-center">
                    Belum ada data presensi untuk kegiatan ini.
                  </p>
                ) : (
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-600">
                        <th className="py-2 px-2 text-left">No</th>
                        <th className="py-2 px-2 text-left">Nama Orang Tua</th>
                        <th className="py-2 px-2 text-left">Nama Siswa &amp; Kelas</th>
                        <th className="py-2 px-2 text-left">Status Ayah &amp; Ibu</th>
                        <th className="py-2 px-2 text-center">Poin</th>
                        <th className="py-2 px-2 text-left">Catatan</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredFamilies
                        .filter((f) => eventPresensiMap.has(f.guardianId))
                        .map((f, idx) => {
                          const p = eventPresensiMap.get(f.guardianId)!;
                          return (
                            <tr key={p.id} className="border-b border-slate-100">
                              <td className="py-2 px-2">{idx + 1}</td>
                              <td className="py-2 px-2 font-semibold text-slate-900">
                                {f.parentNames}
                              </td>
                              <td className="py-2 px-2 text-slate-700">
                                {f.studentNames} ({f.className})
                              </td>
                              <td className="py-2 px-2">
                                Ayah: {WALI_STATUS_META[p.status_ayah]?.shortLabel} • Ibu:{" "}
                                {WALI_STATUS_META[p.status_ibu]?.shortLabel}
                              </td>
                              <td className="py-2 px-2 text-center font-bold text-teal-800">
                                {formatPoin(Number(p.poin) || 0)}
                              </td>
                              <td className="py-2 px-2 text-slate-600">{p.catatan || "—"}</td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                )}
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* TAB 3: REKAP & PERINGKAT */}
        <TabsContent value="peringkat" className="mt-4 space-y-4">
          <Card className="montessori-card">
            <CardContent className="p-4 flex flex-wrap items-end justify-between gap-3">
              <div className="flex flex-wrap items-end gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Tahun Ajaran</Label>
                  <Input
                    value={filterTahun}
                    onChange={(e) => setFilterTahun(e.target.value)}
                    className="w-36 rounded-xl bg-white"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Semester</Label>
                  <Select value={filterSemester} onValueChange={setFilterSemester}>
                    <SelectTrigger className="w-40 rounded-xl bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Semua Semester</SelectItem>
                      <SelectItem value="Ganjil">Ganjil</SelectItem>
                      <SelectItem value="Genap">Genap</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleExportCsv}
                  className="rounded-xl text-xs"
                >
                  <Download className="h-3.5 w-3.5 mr-1.5" />
                  Export CSV
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={handlePrintRekapSemester}
                  className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs"
                >
                  <Printer className="h-3.5 w-3.5 mr-1.5" />
                  Cetak / PDF Rekap Semester
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="montessori-card">
            <CardContent className="p-4 overflow-x-auto">
              {rankingRows.length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">
                  Belum ada data poin pada filter ini.
                </p>
              ) : (
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-600">
                      <th className="py-2 px-2 text-center">Peringkat</th>
                      <th className="py-2 px-2 text-left">Nama Orang Tua</th>
                      <th className="py-2 px-2 text-left">Nama Siswa &amp; Kelas</th>
                      <th className="py-2 px-2 text-center">Hadir</th>
                      <th className="py-2 px-2 text-center">Online</th>
                      <th className="py-2 px-2 text-center">Udzur</th>
                      <th className="py-2 px-2 text-center">Partisipasi</th>
                      <th className="py-2 px-2 text-center">Total Poin</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rankingRows.map((r) => (
                      <tr
                        key={r.guardianId}
                        className={`border-b border-slate-100 ${
                          r.rank <= 3 ? "bg-amber-50/60" : ""
                        }`}
                      >
                        <td className="py-2.5 px-2 text-center font-bold">
                          {r.rank <= 3 ? (
                            <span className="inline-flex items-center gap-1 text-amber-700">
                              <Award className="h-3.5 w-3.5" /> #{r.rank}
                            </span>
                          ) : (
                            `#${r.rank}`
                          )}
                        </td>
                        <td className="py-2.5 px-2 font-semibold text-slate-900">
                          {r.parentName}
                        </td>
                        <td className="py-2.5 px-2 text-slate-700">{r.studentAndClass}</td>
                        <td className="py-2.5 px-2 text-center">{r.hadir}</td>
                        <td className="py-2.5 px-2 text-center">{r.online}</td>
                        <td className="py-2.5 px-2 text-center">{r.udzur}</td>
                        <td className="py-2.5 px-2 text-center">{r.totalPartisipasi}</td>
                        <td className="py-2.5 px-2 text-center font-extrabold text-teal-800">
                          {formatPoin(r.totalPoin)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Modal Tambah/Edit Kegiatan */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-lg rounded-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Edit Kegiatan Wali Murid" : "Tambah Kegiatan Wali Murid"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs">Judul Kegiatan *</Label>
              <Input
                value={form.judul}
                onChange={(e) => setForm((f) => ({ ...f, judul: e.target.value }))}
                placeholder="Contoh: Kajian Parenting Wali Murid"
                className="rounded-xl"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Kategori</Label>
                <Select
                  value={form.kategori}
                  onValueChange={(v) => setForm((f) => ({ ...f, kategori: v }))}
                >
                  <SelectTrigger className="rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {KATEGORI_OPTIONS.map((k) => (
                      <SelectItem key={k} value={k}>
                        {k}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Tanggal *</Label>
                <Input
                  type="date"
                  value={form.tanggal}
                  onChange={(e) => setForm((f) => ({ ...f, tanggal: e.target.value }))}
                  className="rounded-xl"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Jam Mulai</Label>
                <Input
                  type="time"
                  value={form.waktu_mulai}
                  onChange={(e) => setForm((f) => ({ ...f, waktu_mulai: e.target.value }))}
                  className="rounded-xl"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Jam Selesai</Label>
                <Input
                  type="time"
                  value={form.waktu_selesai}
                  onChange={(e) => setForm((f) => ({ ...f, waktu_selesai: e.target.value }))}
                  className="rounded-xl"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Semester</Label>
                <Select
                  value={form.semester}
                  onValueChange={(v) => setForm((f) => ({ ...f, semester: v }))}
                >
                  <SelectTrigger className="rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Ganjil">Ganjil</SelectItem>
                    <SelectItem value="Genap">Genap</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Tahun Ajaran</Label>
                <Input
                  value={form.tahun_ajaran}
                  onChange={(e) => setForm((f) => ({ ...f, tahun_ajaran: e.target.value }))}
                  className="rounded-xl"
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Lokasi</Label>
              <Input
                value={form.lokasi}
                onChange={(e) => setForm((f) => ({ ...f, lokasi: e.target.value }))}
                className="rounded-xl"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Deskripsi</Label>
              <Textarea
                rows={2}
                value={form.deskripsi}
                onChange={(e) => setForm((f) => ({ ...f, deskripsi: e.target.value }))}
                className="rounded-xl"
              />
            </div>

            <div className="space-y-2 rounded-xl border border-slate-200 p-3">
              <div className="flex items-center justify-between">
                <Label className="text-xs">Dihitung Poin Wali Murid Terbaik</Label>
                <Switch
                  checked={form.is_point_enabled}
                  onCheckedChange={(v) => setForm((f) => ({ ...f, is_point_enabled: v }))}
                />
              </div>
              <div className="flex items-center justify-between">
                <Label className="text-xs">Tersedia Live / Hadir Online</Label>
                <Switch
                  checked={form.is_online_available}
                  onCheckedChange={(v) => setForm((f) => ({ ...f, is_online_available: v }))}
                />
              </div>
              <div className="flex items-center justify-between">
                <Label className="text-xs">Buka Presensi Wali</Label>
                <Switch
                  checked={form.is_presensi_open}
                  onCheckedChange={(v) => setForm((f) => ({ ...f, is_presensi_open: v }))}
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setModalOpen(false)} className="rounded-xl">
              Batal
            </Button>
            <Button
              disabled={saveKegiatanMutation.isPending}
              onClick={() => saveKegiatanMutation.mutate()}
              className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white"
            >
              {saveKegiatanMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Simpan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
