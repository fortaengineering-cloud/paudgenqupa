import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Award, CalendarDays, CheckCircle2, Loader2, MapPin, Send } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { BilingualHeading } from "@/components/shared/BilingualHeading";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  buildStatusSummary,
  calcTotalKegiatanPoin,
  formatPoin,
  WALI_STATUS_META,
  type WaliPresensiStatus,
} from "@/lib/kegiatanWaliPoints";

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
}

interface PresensiWali {
  id: string;
  kegiatan_id: string;
  orangtua_id: string;
  status_ayah: WaliPresensiStatus;
  status_ibu: WaliPresensiStatus;
  poin: number;
  catatan: string | null;
  waktu_presensi: string;
}

export default function ParentKegiatanWaliPage() {
  const { user, profile } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [drafts, setDrafts] = useState<
    Record<
      string,
      { status_ayah: WaliPresensiStatus; status_ibu: WaliPresensiStatus; catatan: string }
    >
  >({});

  const { data: guardianId = "" } = useQuery({
    queryKey: ["parent-guardian-id", user?.id, profile?.id],
    enabled: Boolean(user?.id || profile?.id),
    queryFn: async () => {
      if (!profile?.id) return "";
      const { data } = await supabase
        .from("guardians")
        .select("id")
        .eq("profile_id", profile.id)
        .limit(1)
        .maybeSingle();
      return data?.id ?? "";
    },
  });

  const { data: kegiatanList = [], isLoading } = useQuery({
    queryKey: ["parent-kegiatan-wali"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("kegiatan_wali")
        .select("*")
        .order("tanggal", { ascending: false });
      if (error) throw error;
      return (data ?? []) as KegiatanWali[];
    },
  });

  const { data: myPresensi = [] } = useQuery({
    queryKey: ["parent-presensi-kegiatan", guardianId],
    enabled: Boolean(guardianId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("presensi_kegiatan_wali")
        .select("*")
        .eq("orangtua_id", guardianId);
      if (error) throw error;
      return (data ?? []) as PresensiWali[];
    },
  });

  const presensiMap = useMemo(
    () => new Map(myPresensi.map((p) => [p.kegiatan_id, p])),
    [myPresensi]
  );

  const totalSemesterPoints = useMemo(() => {
    const pointIds = new Set(
      kegiatanList.filter((k) => k.is_point_enabled).map((k) => k.id)
    );
    return myPresensi.reduce(
      (sum, p) => (pointIds.has(p.kegiatan_id) ? sum + (Number(p.poin) || 0) : sum),
      0
    );
  }, [kegiatanList, myPresensi]);

  const submitMutation = useMutation({
    mutationFn: async (k: KegiatanWali) => {
      if (!guardianId) throw new Error("Akun wali belum terhubung ke data orang tua.");
      const saved = presensiMap.get(k.id);
      const d = drafts[k.id] ?? {
        status_ayah: saved?.status_ayah ?? "tidak_hadir",
        status_ibu: saved?.status_ibu ?? "tidak_hadir",
        catatan: saved?.catatan ?? "",
      };

      if (d.status_ayah === "tidak_hadir" && d.status_ibu === "tidak_hadir") {
        throw new Error("Pilih minimal status Ayah atau Ibu.");
      }
      if ((d.status_ayah === "udzur" || d.status_ibu === "udzur") && !d.catatan.trim()) {
        throw new Error("Mohon isi keterangan alasan Udzur Syar'i.");
      }

      const poin = calcTotalKegiatanPoin(
        d.status_ayah,
        d.status_ibu,
        k.is_point_enabled,
        k.is_online_available
      );

      const { error } = await supabase.from("presensi_kegiatan_wali").upsert(
        {
          kegiatan_id: k.id,
          orangtua_id: guardianId,
          status_ayah: d.status_ayah,
          status_ibu: d.status_ibu,
          status_kehadiran: buildStatusSummary(d.status_ayah, d.status_ibu),
          poin,
          catatan: d.catatan.trim() || null,
          waktu_presensi: new Date().toISOString(),
        },
        { onConflict: "kegiatan_id,orangtua_id" }
      );
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["parent-presensi-kegiatan", guardianId] });
      toast({
        title: "Presensi tersimpan",
        description: "Terima kasih atas partisipasi Ayah & Bunda.",
      });
    },
    onError: (e: Error) => {
      toast({
        title: "Gagal mengirim presensi",
        description: e.message,
        variant: "destructive",
      });
    },
  });

  return (
    <div className="space-y-6 pb-20">
      <BilingualHeading
        idText="Kegiatan & Presensi Wali Murid"
        enText="Parent Events & Attendance"
        subtitleId="Konfirmasi kehadiran kajian/kegiatan dan pantau poin wali murid terbaik"
        subtitleEn="Confirm parent event attendance and track semester participation points"
      />

      {/* Top Summary Card */}
      <Card className="border-teal-200 bg-gradient-to-r from-teal-700 to-teal-900 text-white shadow-md">
        <CardContent className="p-5 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-teal-100">
              Total Poin Kehadiran Semester Ini
            </p>
            <p className="text-3xl font-extrabold">
              {formatPoin(totalSemesterPoints)} Poin
            </p>
          </div>
          <div className="h-12 w-12 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
            <Award className="h-6 w-6 text-amber-300" />
          </div>
        </CardContent>
      </Card>

      {isLoading ? (
        <Card className="p-8 text-center text-sm text-slate-500">Memuat kegiatan...</Card>
      ) : kegiatanList.length === 0 ? (
        <Card className="p-8 text-center text-sm text-slate-500">
          Belum ada jadwal kegiatan wali murid saat ini.
        </Card>
      ) : (
        <div className="space-y-4">
          {kegiatanList.map((k) => {
            const saved = presensiMap.get(k.id);
            const d = drafts[k.id] ?? {
              status_ayah: saved?.status_ayah ?? ("tidak_hadir" as WaliPresensiStatus),
              status_ibu: saved?.status_ibu ?? ("tidak_hadir" as WaliPresensiStatus),
              catatan: saved?.catatan ?? "",
            };
            const setDraft = (patch: Partial<typeof d>) =>
              setDrafts((prev) => ({ ...prev, [k.id]: { ...d, ...patch } }));

            const options: WaliPresensiStatus[] = k.is_online_available
              ? ["hadir", "hadir_online", "udzur", "tidak_hadir"]
              : ["hadir", "udzur", "tidak_hadir"];

            const estPoin = calcTotalKegiatanPoin(
              d.status_ayah,
              d.status_ibu,
              k.is_point_enabled,
              k.is_online_available
            );
            const needsNote =
              d.status_ayah === "udzur" ||
              d.status_ibu === "udzur" ||
              d.status_ayah === "hadir_online" ||
              d.status_ibu === "hadir_online";
            const bothAbsent = d.status_ayah === "tidak_hadir" && d.status_ibu === "tidak_hadir";

            return (
              <Card key={k.id} className="montessori-card">
                <CardContent className="p-5 space-y-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="outline" className="text-[11px] bg-teal-50 text-teal-800 border-teal-200">
                        {k.kategori || "Kegiatan"}
                      </Badge>
                      {k.is_point_enabled && (
                        <Badge variant="outline" className="text-[11px] bg-amber-50 text-amber-800 border-amber-200">
                          Poin Wali Terbaik (0,5–4 Poin)
                        </Badge>
                      )}
                      {k.is_online_available && (
                        <Badge variant="outline" className="text-[11px] bg-blue-50 text-blue-800 border-blue-200">
                          Tersedia Live Online
                        </Badge>
                      )}
                      {saved && (
                        <Badge variant="outline" className="text-[11px] bg-emerald-50 text-emerald-800 border-emerald-200">
                          <CheckCircle2 className="h-3 w-3 mr-1" />
                          Tercatat ({formatPoin(Number(saved.poin) || 0)} Poin)
                        </Badge>
                      )}
                    </div>

                    <h3 className="text-base font-bold text-slate-900">{k.judul}</h3>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <CalendarDays className="h-3.5 w-3.5 text-teal-700" />
                        {new Date(`${k.tanggal}T00:00:00`).toLocaleDateString("id-ID", {
                          day: "numeric",
                          month: "long",
                          year: "numeric",
                        })}
                        {k.waktu_mulai ? ` • ${k.waktu_mulai.slice(0, 5)}` : ""}
                      </span>
                      {k.lokasi && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-teal-700" />
                          {k.lokasi}
                        </span>
                      )}
                    </div>
                    {k.deskripsi && <p className="text-xs text-slate-600 pt-1">{k.deskripsi}</p>}
                  </div>

                  {k.is_presensi_open ? (
                    <div className="rounded-xl border border-slate-200 bg-[#FAF8F3] p-3.5 space-y-3">
                      {(["ayah", "ibu"] as const).map((role) => {
                        const val = role === "ayah" ? d.status_ayah : d.status_ibu;
                        return (
                          <div key={role} className="space-y-1.5">
                            <Label className="text-xs font-bold text-slate-800 capitalize">
                              Kehadiran {role === "ayah" ? "Ayah" : "Ibu"}
                            </Label>
                            <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-1.5">
                              {options.map((opt) => {
                                const meta = WALI_STATUS_META[opt];
                                const active = val === opt;
                                return (
                                  <button
                                    key={opt}
                                    type="button"
                                    onClick={() =>
                                      setDraft(
                                        role === "ayah"
                                          ? { status_ayah: opt }
                                          : { status_ibu: opt }
                                      )
                                    }
                                    className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                                      active
                                        ? "bg-teal-600 text-white border-teal-600"
                                        : "bg-white text-slate-700 border-slate-200 hover:border-teal-300"
                                    }`}
                                  >
                                    {meta.shortLabel}
                                    {k.is_point_enabled && meta.poin > 0
                                      ? ` (+${formatPoin(meta.poin)})`
                                      : k.is_point_enabled
                                      ? " (0)"
                                      : ""}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}

                      {needsNote && (
                        <div className="space-y-1">
                          <Label className="text-xs">
                            Keterangan Udzur / Alasan Online{" "}
                            {d.status_ayah === "udzur" || d.status_ibu === "udzur" ? "*" : ""}
                          </Label>
                          <Input
                            value={d.catatan}
                            onChange={(e) => setDraft({ catatan: e.target.value })}
                            placeholder="Contoh: Sedang dinas luar kota / mengikuti via live..."
                            className="rounded-xl bg-white text-xs"
                          />
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        {k.is_point_enabled ? (
                          <span className="text-xs font-semibold text-teal-800">
                            Estimasi Poin: +{formatPoin(estPoin)} Poin
                          </span>
                        ) : (
                          <span />
                        )}
                        <Button
                          type="button"
                          size="sm"
                          disabled={bothAbsent || submitMutation.isPending || !guardianId}
                          onClick={() => submitMutation.mutate(k)}
                          className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs"
                        >
                          {submitMutation.isPending ? (
                            <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                          ) : (
                            <Send className="h-3.5 w-3.5 mr-1.5" />
                          )}
                          {saved ? "Perbarui Presensi" : "Kirim Presensi"}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 italic">
                      Presensi untuk kegiatan ini sudah ditutup.
                    </p>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
