import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Camera,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  MapPin,
  RefreshCw,
  UserCheck,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { BilingualHeading } from "@/components/shared/BilingualHeading";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface TeacherAttendanceRow {
  id: string;
  teacher_user_id: string;
  teacher_name: string;
  attendance_date: string;
  check_in_at: string | null;
  check_out_at: string | null;
  check_in_photo_url: string | null;
  check_out_photo_url: string | null;
  check_in_lat: number | null;
  check_in_lng: number | null;
  check_in_accuracy: number | null;
  check_in_distance_m: number | null;
  check_out_lat: number | null;
  check_out_lng: number | null;
  face_verified: boolean | null;
}

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export default function TeacherAttendancePage() {
  const { user, profile, isAdminUser } = useAuth();
  const queryClient = useQueryClient();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [faceDetected, setFaceDetected] = useState(true);
  const [gps, setGps] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const todayStr = new Date().toISOString().slice(0, 10);
  const monthPrefix = todayStr.slice(0, 7);

  const { data: schoolCoords } = useQuery({
    queryKey: ["school-geofence"],
    queryFn: async () => {
      const { data } = await (supabase as unknown as {
        from: (t: string) => {
          select: (c: string) => {
            limit: (n: number) => {
              maybeSingle: () => Promise<{
                data: { school_lat?: number; school_lng?: number; geofence_radius_m?: number } | null;
              }>;
            };
          };
        };
      })
        .from("school_profile")
        .select("school_lat, school_lng, geofence_radius_m")
        .limit(1)
        .maybeSingle();
      return data;
    },
  });

  const { data: myHistory = [] } = useQuery({
    queryKey: ["teacher-attendance-me", user?.id, monthPrefix],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      const { data, error } = await (supabase as unknown as {
        from: (t: string) => {
          select: (c: string) => {
            eq: (k: string, v: string) => {
              gte: (k2: string, v2: string) => {
                order: (col: string, opts: { ascending: boolean }) => Promise<{
                  data: TeacherAttendanceRow[] | null;
                  error: Error | null;
                }>;
              };
            };
          };
        };
      })
        .from("teacher_attendance")
        .select("*")
        .eq("teacher_user_id", user!.id)
        .gte("attendance_date", `${monthPrefix}-01`)
        .order("attendance_date", { ascending: false });
      if (error) return [];
      return data ?? [];
    },
  });

  const { data: allRecap = [] } = useQuery({
    queryKey: ["teacher-attendance-all", monthPrefix],
    enabled: Boolean(isAdminUser),
    queryFn: async () => {
      const { data, error } = await (supabase as unknown as {
        from: (t: string) => {
          select: (c: string) => {
            gte: (k: string, v: string) => {
              order: (col: string, opts: { ascending: boolean }) => Promise<{
                data: TeacherAttendanceRow[] | null;
                error: Error | null;
              }>;
            };
          };
        };
      })
        .from("teacher_attendance")
        .select("*")
        .gte("attendance_date", `${monthPrefix}-01`)
        .order("attendance_date", { ascending: false });
      if (error) return [];
      return data ?? [];
    },
  });

  const todayRecord = myHistory.find((r) => r.attendance_date === todayStr) ?? null;

  const refreshGps = () => {
    if (!navigator.geolocation) {
      setGpsError("GPS tidak didukung di perangkat ini.");
      return;
    }
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGps({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy),
        });
      },
      (err) => {
        setGpsError(err.message || "Gagal mendapatkan lokasi GPS.");
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCameraActive(true);
    } catch (err) {
      toast({
        title: "Kamera tidak dapat diakses",
        description: err instanceof Error ? err.message : "Izinkan akses kamera depan.",
        variant: "destructive",
      });
    }
  };

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraActive(false);
  };

  useEffect(() => {
    refreshGps();
    return () => stopCamera();
  }, []);

  // Optional native FaceDetector check when available
  useEffect(() => {
    if (!cameraActive || !videoRef.current) return;
    const FaceDetectorCtor = (window as unknown as {
      FaceDetector?: new () => { detect: (el: HTMLVideoElement) => Promise<unknown[]> };
    }).FaceDetector;
    if (!FaceDetectorCtor) {
      setFaceDetected(true);
      return;
    }
    const detector = new FaceDetectorCtor();
    const timer = setInterval(async () => {
      if (!videoRef.current || videoRef.current.readyState < 2) return;
      try {
        const faces = await detector.detect(videoRef.current);
        setFaceDetected(faces.length > 0);
      } catch {
        setFaceDetected(true);
      }
    }, 800);
    return () => clearInterval(timer);
  }, [cameraActive]);

  const distanceM =
    gps && schoolCoords?.school_lat != null && schoolCoords?.school_lng != null
      ? haversineMeters(gps.lat, gps.lng, schoolCoords.school_lat, schoolCoords.school_lng)
      : null;

  const handleCaptureAndSubmit = async (mode: "in" | "out") => {
    if (!user || !videoRef.current) return;
    setSubmitting(true);
    try {
      const video = videoRef.current;
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas tidak tersedia");

      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      // Stamp metadata onto photo
      const now = new Date();
      const timeWib = now.toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
      const stamp = `${todayStr} ${timeWib} WIB${
        gps ? ` | ${gps.lat.toFixed(5)}, ${gps.lng.toFixed(5)}` : ""
      }`;
      ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
      ctx.fillRect(0, canvas.height - 32, canvas.width, 32);
      ctx.fillStyle = "#ffffff";
      ctx.font = "13px sans-serif";
      ctx.fillText(stamp, 10, canvas.height - 11);

      const blob = await new Promise<Blob | null>((res) =>
        canvas.toBlob((b) => res(b), "image/jpeg", 0.85)
      );
      if (!blob) throw new Error("Gagal mengambil gambar");

      const path = `teacher/${user.id}/${todayStr}_${mode}_${Date.now()}.jpg`;
      const { error: uploadErr } = await supabase.storage
        .from("attendance-photos")
        .upload(path, blob, { upsert: true, contentType: "image/jpeg" });
      if (uploadErr) throw uploadErr;

      const { data: pub } = supabase.storage.from("attendance-photos").getPublicUrl(path);
      const photoUrl = pub?.publicUrl || path;

      const teacherName =
        profile?.name || user.email?.split("@")[0] || "Ustadzah";

      const table = (supabase as unknown as {
        from: (t: string) => {
          insert: (v: unknown) => Promise<{ error: Error | null }>;
          update: (v: unknown) => { eq: (k: string, val: string) => Promise<{ error: Error | null }> };
        };
      }).from("teacher_attendance");

      if (mode === "in") {
        const payload = {
          teacher_user_id: user.id,
          teacher_name: teacherName,
          attendance_date: todayStr,
          check_in_at: now.toISOString(),
          check_in_photo_url: photoUrl,
          check_in_lat: gps?.lat ?? null,
          check_in_lng: gps?.lng ?? null,
          check_in_accuracy: gps?.accuracy ?? null,
          check_in_distance_m: distanceM,
          face_verified: faceDetected,
          device_info: navigator.userAgent.slice(0, 120),
        };
        const { error } = todayRecord
          ? await table.update(payload).eq("id", todayRecord.id)
          : await table.insert(payload);
        if (error) throw error;
      } else {
        if (!todayRecord) throw new Error("Belum ada data absen masuk hari ini.");
        const { error } = await table
          .update({
            check_out_at: now.toISOString(),
            check_out_photo_url: photoUrl,
            check_out_lat: gps?.lat ?? null,
            check_out_lng: gps?.lng ?? null,
            check_out_accuracy: gps?.accuracy ?? null,
            check_out_distance_m: distanceM,
          })
          .eq("id", todayRecord.id);
        if (error) throw error;
      }

      stopCamera();
      await queryClient.invalidateQueries({ queryKey: ["teacher-attendance-me"] });
      await queryClient.invalidateQueries({ queryKey: ["teacher-attendance-all"] });

      toast({
        title: mode === "in" ? "Absen Masuk Berhasil" : "Absen Pulang Berhasil",
        description: `Tercatat pukul ${timeWib} WIB.`,
      });
    } catch (err) {
      toast({
        title: "Gagal menyimpan absensi",
        description: err instanceof Error ? err.message : "Terjadi kesalahan.",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <BilingualHeading
        idText="Absensi Guru / Ustadzat"
        enText="Teacher Selfie & GPS Attendance"
        subtitleId="Absen masuk & pulang menggunakan kamera depan dan titik koordinat GPS"
        subtitleEn="Clock in and out with front camera verification and GPS coordinates"
      />

      <Tabs defaultValue="absen">
        <TabsList className="rounded-xl">
          <TabsTrigger value="absen">Absen Hari Ini</TabsTrigger>
          <TabsTrigger value="riwayat">Riwayat Saya</TabsTrigger>
          {isAdminUser && <TabsTrigger value="rekap">Rekap Semua Guru (Admin)</TabsTrigger>}
        </TabsList>

        <TabsContent value="absen" className="mt-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Camera & GPS Card */}
            <Card className="montessori-card">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <Camera className="h-4 w-4 text-teal-600" />
                  Kamera Depan &amp; GPS
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="relative w-full aspect-[4/3] rounded-2xl overflow-hidden bg-slate-900 flex items-center justify-center">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className={`w-full h-full object-cover ${cameraActive ? "" : "hidden"}`}
                  />
                  {cameraActive && (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <div
                        className={`w-44 h-56 rounded-full border-2 border-dashed ${
                          faceDetected ? "border-emerald-400" : "border-amber-400"
                        }`}
                      />
                    </div>
                  )}
                  {!cameraActive && (
                    <Button
                      type="button"
                      onClick={startCamera}
                      className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white"
                    >
                      <Camera className="h-4 w-4 mr-1.5" />
                      Buka Kamera Depan
                    </Button>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-700 flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-teal-600" />
                      Koordinat GPS
                    </span>
                    <button
                      type="button"
                      onClick={refreshGps}
                      className="text-teal-700 hover:underline flex items-center gap-1"
                    >
                      <RefreshCw className="h-3 w-3" />
                      Refresh
                    </button>
                  </div>
                  {gps ? (
                    <p className="text-slate-600 font-mono text-[11px]">
                      {gps.lat.toFixed(5)}, {gps.lng.toFixed(5)} (±{gps.accuracy}m)
                      {distanceM !== null ? ` • Jarak sekolah: ${distanceM}m` : ""}
                    </p>
                  ) : (
                    <p className="text-amber-700">{gpsError || "Mengambil lokasi GPS..."}</p>
                  )}
                </div>

                {cameraActive && (
                  <div className="flex flex-wrap gap-2">
                    {!todayRecord?.check_in_at && (
                      <Button
                        type="button"
                        disabled={submitting || !faceDetected}
                        onClick={() => handleCaptureAndSubmit("in")}
                        className="flex-1 rounded-xl bg-teal-600 hover:bg-teal-700 text-white"
                      >
                        {submitting ? (
                          <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                        ) : (
                          <UserCheck className="h-4 w-4 mr-1.5" />
                        )}
                        Ambil Foto &amp; Absen Masuk
                      </Button>
                    )}
                    {todayRecord?.check_in_at && !todayRecord?.check_out_at && (
                      <Button
                        type="button"
                        disabled={submitting || !faceDetected}
                        onClick={() => handleCaptureAndSubmit("out")}
                        className="flex-1 rounded-xl bg-amber-600 hover:bg-amber-700 text-white"
                      >
                        {submitting ? (
                          <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                        ) : (
                          <Clock className="h-4 w-4 mr-1.5" />
                        )}
                        Ambil Foto &amp; Absen Pulang
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      onClick={stopCamera}
                      className="rounded-xl"
                    >
                      Tutup Kamera
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Today Status Card */}
            <Card className="montessori-card">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-teal-600" />
                  Status Hari Ini ({todayStr})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs sm:text-sm">
                <div className="rounded-xl border border-slate-200 p-3 flex justify-between items-center">
                  <span className="text-slate-600">Jam Masuk</span>
                  <span className="font-bold text-teal-800">
                    {todayRecord?.check_in_at
                      ? new Date(todayRecord.check_in_at).toLocaleTimeString("id-ID", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : "-"}
                  </span>
                </div>
                <div className="rounded-xl border border-slate-200 p-3 flex justify-between items-center">
                  <span className="text-slate-600">Jam Pulang</span>
                  <span className="font-bold text-amber-800">
                    {todayRecord?.check_out_at
                      ? new Date(todayRecord.check_out_at).toLocaleTimeString("id-ID", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : "-"}
                  </span>
                </div>
                {todayRecord?.check_in_lat != null && todayRecord?.check_in_lng != null && (
                  <a
                    href={`https://maps.google.com/?q=${todayRecord.check_in_lat},${todayRecord.check_in_lng}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs text-teal-700 hover:underline"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Lihat Lokasi di Google Maps
                  </a>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="riwayat" className="mt-4">
          <Card className="montessori-card">
            <CardContent className="p-4 sm:p-5 divide-y divide-slate-100 text-xs sm:text-sm">
              {myHistory.length === 0 ? (
                <p className="text-slate-500 py-6 text-center">Belum ada riwayat bulan ini.</p>
              ) : (
                myHistory.map((row) => (
                  <div key={row.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-slate-900">{row.attendance_date}</p>
                      <p className="text-xs text-slate-500">
                        Masuk:{" "}
                        {row.check_in_at
                          ? new Date(row.check_in_at).toLocaleTimeString("id-ID", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })
                          : "-"}{" "}
                        • Pulang:{" "}
                        {row.check_out_at
                          ? new Date(row.check_out_at).toLocaleTimeString("id-ID", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })
                          : "-"}
                      </p>
                    </div>
                    <Badge variant="outline" className="bg-teal-50 text-teal-800 border-teal-200">
                      Hadir
                    </Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {isAdminUser && (
          <TabsContent value="rekap" className="mt-4">
            <Card className="montessori-card">
              <CardContent className="p-4 sm:p-5 divide-y divide-slate-100 text-xs sm:text-sm">
                {allRecap.length === 0 ? (
                  <p className="text-slate-500 py-6 text-center">Belum ada data absensi guru.</p>
                ) : (
                  allRecap.map((row) => (
                    <div
                      key={row.id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3">
                        {row.check_in_photo_url && (
                          <img
                            src={row.check_in_photo_url}
                            alt={row.teacher_name}
                            className="w-11 h-11 rounded-xl object-cover border border-slate-200"
                          />
                        )}
                        <div>
                          <p className="font-bold text-slate-900">{row.teacher_name}</p>
                          <p className="text-xs text-slate-500">
                            {row.attendance_date} • Masuk:{" "}
                            {row.check_in_at
                              ? new Date(row.check_in_at).toLocaleTimeString("id-ID", {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })
                              : "-"}{" "}
                            • Pulang:{" "}
                            {row.check_out_at
                              ? new Date(row.check_out_at).toLocaleTimeString("id-ID", {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })
                              : "-"}
                          </p>
                        </div>
                      </div>
                      {row.check_in_lat != null && row.check_in_lng != null && (
                        <a
                          href={`https://maps.google.com/?q=${row.check_in_lat},${row.check_in_lng}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-teal-700 hover:underline shrink-0"
                        >
                          <MapPin className="h-3.5 w-3.5" />
                          Maps
                        </a>
                      )}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
