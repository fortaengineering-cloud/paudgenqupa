import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Image as ImageIcon, Loader2, Printer, Tag, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { BilingualHeading } from "@/components/shared/BilingualHeading";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { SchoolClass, Student } from "@/types/database";

interface StudentWithClass {
  student: Student;
  classLabel: string;
  classId: string | null;
}

function chunkArray<T>(arr: T[], size: number): T[][] {
  if (size <= 0) return [arr];
  const chunks: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}

async function resolveStudentPhotoUrl(student: Student): Promise<string | null> {
  const metaObj = (student.metadata ?? {}) as Record<string, unknown>;
  const metaFoto = typeof metaObj.foto === "string" ? metaObj.foto : "";
  const raw = (student.photo_url || metaFoto || "").trim();
  if (!raw) return null;
  if (raw.startsWith("data:")) return raw;

  if (raw.startsWith("http")) {
    const match = raw.match(/\/storage\/v1\/object\/(?:sign|public)\/([^/]+)\/([^?]+)/);
    if (match) {
      const [, bucket, objPath] = match;
      const decodedPath = decodeURIComponent(objPath);
      const { data } = await supabase.storage
        .from(bucket)
        .createSignedUrl(decodedPath, 3600);
      if (data?.signedUrl) return data.signedUrl;
    }
    return raw;
  }

  const cleanPath = raw.replace(/^\/+/, "");
  const knownBuckets = ["student-photos", "ppdb-files", "student-portfolios"];
  const matchedPrefix = knownBuckets.find((b) => cleanPath.startsWith(`${b}/`));
  const bucketsToTry = matchedPrefix ? [matchedPrefix] : knownBuckets;

  for (const bucket of bucketsToTry) {
    const pathInBucket = matchedPrefix
      ? cleanPath.slice(matchedPrefix.length + 1)
      : cleanPath;
    const { data, error } = await supabase.storage
      .from(bucket)
      .createSignedUrl(pathInBucket, 3600);
    if (!error && data?.signedUrl) return data.signedUrl;
  }

  const pub = supabase.storage.from("student-photos").getPublicUrl(cleanPath);
  return pub.data?.publicUrl ?? null;
}

export default function AdminPrintLabelsPage() {
  const [activeTab, setActiveTab] = useState<"labels" | "photos">("labels");
  const [selectedClassId, setSelectedClassId] = useState<string>("all");
  const [photoCopies, setPhotoCopies] = useState<string>("1");
  const [showPhotoCaption, setShowPhotoCaption] = useState<boolean>(true);
  const [photoUrls, setPhotoUrls] = useState<Record<string, string | null>>({});
  const [photosLoading, setPhotosLoading] = useState<boolean>(false);

  const { data, isLoading } = useQuery({
    queryKey: ["print-labels-students"],
    queryFn: async () => {
      const [studentsRes, classesRes, enrollmentsRes] = await Promise.all([
        supabase
          .from("students")
          .select("*")
          .eq("status", "active")
          .order("full_name", { ascending: true }),
        supabase.from("classes").select("*").order("name", { ascending: true }),
        supabase
          .from("enrollments")
          .select("student_id, class_id, status, updated_at, created_at")
          .eq("status", "active")
          .order("updated_at", { ascending: false }),
      ]);

      if (studentsRes.error) throw studentsRes.error;
      if (classesRes.error) throw classesRes.error;
      if (enrollmentsRes.error) throw enrollmentsRes.error;

      const classes = (classesRes.data ?? []) as SchoolClass[];
      const classMap = new Map(classes.map((c) => [c.id, c]));

      const enrollmentByStudent = new Map<string, string>();
      for (const e of enrollmentsRes.data ?? []) {
        if (!enrollmentByStudent.has(e.student_id)) {
          enrollmentByStudent.set(e.student_id, e.class_id);
        }
      }

      const students = ((studentsRes.data ?? []) as Student[]).map((student) => {
        const classId = enrollmentByStudent.get(student.id) ?? null;
        const cls = classId ? classMap.get(classId) : undefined;
        const classLabel = cls
          ? cls.level
            ? `${cls.level} / ${cls.name}`
            : cls.name
          : "Belum Ada Kelas";
        return {
          student,
          classId,
          classLabel,
        } satisfies StudentWithClass;
      });

      students.sort((a, b) => {
        const clsCmp = a.classLabel.localeCompare(b.classLabel, "id");
        if (clsCmp !== 0) return clsCmp;
        return a.student.full_name.localeCompare(b.student.full_name, "id");
      });

      return { students, classes };
    },
  });

  const filteredStudents = useMemo(() => {
    const list = data?.students ?? [];
    if (selectedClassId === "all") return list;
    return list.filter((item) => item.classId === selectedClassId);
  }, [data?.students, selectedClassId]);

  useEffect(() => {
    let active = true;
    const loadAllPhotos = async () => {
      const list = data?.students ?? [];
      if (list.length === 0) {
        if (active) setPhotoUrls({});
        return;
      }
      setPhotosLoading(true);
      try {
        const entries = await Promise.all(
          list.map(async ({ student }) => {
            const url = await resolveStudentPhotoUrl(student);
            return [student.id, url] as const;
          })
        );
        if (active) {
          setPhotoUrls(Object.fromEntries(entries));
        }
      } finally {
        if (active) setPhotosLoading(false);
      }
    };
    void loadAllPhotos();
    return () => {
      active = false;
    };
  }, [data?.students]);

  const labelPages = useMemo(() => chunkArray(filteredStudents, 16), [filteredStudents]);

  const expandedPhotoItems = useMemo(() => {
    const copies = Math.max(1, Number(photoCopies) || 1);
    const items: Array<StudentWithClass & { copyIndex: number }> = [];
    for (const item of filteredStudents) {
      for (let i = 0; i < copies; i++) {
        items.push({ ...item, copyIndex: i });
      }
    }
    return items;
  }, [filteredStudents, photoCopies]);

  const photoPages = useMemo(
    () => chunkArray(expandedPhotoItems, showPhotoCaption ? 25 : 30),
    [expandedPhotoItems, showPhotoCaption]
  );

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      <style>{`
        @media print {
          @page {
            size: 215mm 330mm;
            margin: 0;
          }
          body {
            background: #ffffff !important;
          }
          .f4-sheet {
            width: 215mm !important;
            min-height: 330mm !important;
            height: 330mm !important;
            margin: 0 !important;
            box-shadow: none !important;
            border: none !important;
            border-radius: 0 !important;
            page-break-after: always !important;
            break-after: page !important;
          }
          .f4-sheet:last-child {
            page-break-after: auto !important;
            break-after: auto !important;
          }
        }
      `}</style>

      {/* Header & Controls (hidden on print) */}
      <div className="print:hidden space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <BilingualHeading
            idText="Cetak Label & Pas Foto F4"
            enText="Print Student Labels (9x3.7 cm) & Passport Photos (3x4 cm)"
            subtitleId="Siap cetak kertas F4 (21,5 x 33 cm) untuk seluruh murid dan semua kelas"
            subtitleEn="F4 paper layout for all students across all classes"
          />
          <Button
            type="button"
            onClick={handlePrint}
            disabled={isLoading || filteredStudents.length === 0 || (activeTab === "photos" && photosLoading)}
            className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white px-5"
          >
            {activeTab === "photos" && photosLoading ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Printer className="h-4 w-4 mr-2" />
            )}
            Cetak F4 / Simpan PDF
          </Button>
        </div>

        <Card className="montessori-card">
          <CardContent className="p-4 flex flex-wrap items-end gap-4">
            <div className="space-y-1.5 min-w-[220px] flex-1 max-w-xs">
              <Label className="text-xs">Filter Kelas / Class</Label>
              <Select value={selectedClassId} onValueChange={setSelectedClassId}>
                <SelectTrigger className="rounded-xl bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua Kelas / All Classes</SelectItem>
                  {(data?.classes ?? []).map((cls) => (
                    <SelectItem key={cls.id} value={cls.id}>
                      {cls.level ? `${cls.level} / ${cls.name}` : cls.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {activeTab === "photos" && (
              <>
                <div className="space-y-1.5 w-40">
                  <Label className="text-xs">Jumlah per Siswa</Label>
                  <Select value={photoCopies} onValueChange={setPhotoCopies}>
                    <SelectTrigger className="rounded-xl bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">1 foto / siswa</SelectItem>
                      <SelectItem value="2">2 foto / siswa</SelectItem>
                      <SelectItem value="3">3 foto / siswa</SelectItem>
                      <SelectItem value="4">4 foto / siswa</SelectItem>
                      <SelectItem value="6">6 foto / siswa</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 h-10">
                  <Switch
                    checked={showPhotoCaption}
                    onCheckedChange={setShowPhotoCaption}
                  />
                  <span className="text-xs text-slate-700">
                    Label Nama &amp; Kelas di bawah foto
                  </span>
                </div>
              </>
            )}

            <div className="ml-auto flex items-center gap-2 text-xs text-slate-600 bg-teal-50/70 border border-teal-200 rounded-xl px-3 py-2">
              <Users className="h-4 w-4 text-teal-700" />
              <span>
                <strong>{filteredStudents.length}</strong> murid aktif •{" "}
                <strong>
                  {activeTab === "labels" ? labelPages.length : photoPages.length}
                </strong>{" "}
                halaman F4
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as "labels" | "photos")}
        className="space-y-4"
      >
        <TabsList className="print:hidden rounded-xl bg-white border border-slate-200 p-1">
          <TabsTrigger value="labels" className="rounded-lg gap-2 text-xs">
            <Tag className="h-3.5 w-3.5" />
            Label Identitas (9 x 3,7 cm)
          </TabsTrigger>
          <TabsTrigger value="photos" className="rounded-lg gap-2 text-xs">
            <ImageIcon className="h-3.5 w-3.5" />
            Pas Foto (3 x 4 cm)
          </TabsTrigger>
        </TabsList>

        {isLoading ? (
          <div className="py-16 flex items-center justify-center text-slate-500 text-sm">
            <Loader2 className="h-5 w-5 mr-2 animate-spin text-teal-600" />
            Memuat data siswa...
          </div>
        ) : filteredStudents.length === 0 ? (
          <Card className="montessori-card print:hidden">
            <CardContent className="p-8 text-center text-sm text-slate-500">
              Tidak ada data siswa aktif pada filter kelas ini.
            </CardContent>
          </Card>
        ) : (
          <>
            {/* TAB 1: LABEL IDENTITAS 9 x 3.7 CM ON F4 */}
            <TabsContent value="labels" className="m-0">
              <div className="w-full overflow-x-auto pb-4 print:overflow-visible print:pb-0">
                <div className="flex flex-col items-center gap-6 print:gap-0">
                  {labelPages.map((pageItems, pageIdx) => (
                    <div
                      key={pageIdx}
                      className="f4-sheet bg-white shadow-md border border-slate-200 rounded-lg box-border"
                      style={{
                        width: "215mm",
                        minHeight: "330mm",
                        padding: "9mm 14mm",
                      }}
                    >
                      <div
                        className="grid"
                        style={{
                          gridTemplateColumns: "repeat(2, 90mm)",
                          justifyContent: "space-between",
                          rowGap: "2.4mm",
                        }}
                      >
                        {pageItems.map(({ student, classLabel }) => (
                          <div
                            key={student.id}
                            className="box-border rounded-[3mm] border-[1.5px] border-[#99E2D0] bg-[#FCFFFE] flex flex-col justify-between px-[4mm] py-[2.6mm] overflow-hidden"
                            style={{
                              width: "90mm",
                              height: "37mm",
                              breakInside: "avoid",
                              pageBreakInside: "avoid",
                            }}
                          >
                            <div className="text-center">
                              <p className="text-[7.2pt] font-bold tracking-[0.06em] text-[#0F766E] uppercase leading-tight">
                                IDENTITAS PESERTA DIDIK /{" "}
                                <span className="italic">STUDENT IDENTITY</span>
                              </p>
                            </div>

                            <div className="text-center my-auto px-1">
                              <p className="text-[7pt] text-[#475569] leading-tight mb-[0.6mm]">
                                Nama Peserta Didik
                              </p>
                              <p className="text-[10.5pt] font-extrabold text-[#000000] uppercase leading-tight tracking-tight truncate">
                                {student.full_name}
                              </p>
                            </div>

                            <div className="border-t border-[#99E2D0] pt-[1.8mm] grid grid-cols-2 gap-2 text-center">
                              <div>
                                <p className="text-[6.8pt] text-[#475569] leading-tight">
                                  NIS
                                </p>
                                <p className="text-[8.5pt] font-bold text-[#000000] leading-tight mt-[0.3mm]">
                                  {student.nis || "-"}
                                </p>
                              </div>
                              <div>
                                <p className="text-[6.8pt] text-[#475569] leading-tight">
                                  Kelas / Rombel
                                </p>
                                <p className="text-[8.5pt] font-bold text-[#000000] leading-tight mt-[0.3mm] truncate">
                                  {classLabel}
                                </p>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </TabsContent>

            {/* TAB 2: PAS FOTO 3 x 4 CM ON F4 */}
            <TabsContent value="photos" className="m-0">
              <div className="w-full overflow-x-auto pb-4 print:overflow-visible print:pb-0">
                <div className="flex flex-col items-center gap-6 print:gap-0">
                  {photoPages.map((pageItems, pageIdx) => (
                    <div
                      key={pageIdx}
                      className="f4-sheet bg-white shadow-md border border-slate-200 rounded-lg box-border"
                      style={{
                        width: "215mm",
                        minHeight: "330mm",
                        padding: "10mm 12mm",
                      }}
                    >
                      <div
                        className="grid"
                        style={{
                          gridTemplateColumns: "repeat(5, 34mm)",
                          justifyContent: "space-between",
                          rowGap: "5mm",
                        }}
                      >
                        {pageItems.map(({ student, classLabel, copyIndex }) => {
                          const src = photoUrls[student.id];
                          return (
                            <div
                              key={`${student.id}-${copyIndex}`}
                              className="flex flex-col items-center"
                              style={{
                                width: "34mm",
                                breakInside: "avoid",
                                pageBreakInside: "avoid",
                              }}
                            >
                              <div
                                className="border border-slate-300 bg-slate-50 overflow-hidden flex items-center justify-center"
                                style={{
                                  width: "30mm",
                                  height: "40mm",
                                }}
                              >
                                {src ? (
                                  <img
                                    src={src}
                                    alt={student.full_name}
                                    loading="eager"
                                    decoding="sync"
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <span className="text-[7pt] text-slate-400 text-center px-1">
                                    Belum Ada Foto
                                  </span>
                                )}
                              </div>
                              {showPhotoCaption && (
                                <div className="w-[32mm] text-center mt-1">
                                  <p className="text-[7pt] font-bold text-[#000000] leading-tight truncate">
                                    {student.nickname || student.full_name}
                                  </p>
                                  <p className="text-[6pt] text-[#333333] leading-tight truncate">
                                    {student.nis} • {classLabel}
                                  </p>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </TabsContent>
          </>
        )}
      </Tabs>
    </div>
  );
}
