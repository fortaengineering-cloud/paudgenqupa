import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, Crop, ImagePlus, Loader2, Pencil, Trash2, Upload } from "lucide-react";
import { ImageCropRotateDialog } from "@/components/shared/ImageCropRotateDialog";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import {
  clearPortfolioDraftFiles,
  clearPortfolioDraftText,
  loadPortfolioDraftFiles,
  loadPortfolioDraftText,
  savePortfolioDraftFiles,
  savePortfolioDraftText,
} from "@/lib/portfolioDraftStorage";
import { useTeacherScope } from "@/hooks/useTeacherScope";
import { BilingualHeading } from "@/components/shared/BilingualHeading";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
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
import type { ReportTerm, Student, StudentPortfolio } from "@/types/database";

const ASPECT_TAGS = [
  "Keislaman / Islamic Values",
  "Life Skill Montessori",
  "Sensorial & Kognitif",
  "Bahasa & Literasi",
  "Motorik & Prakarya",
  "Sosial Emosional",
];

export default function TeacherPortfolioPage() {
  const { isRestrictedTeacher, filterClasses, filterStudents } = useTeacherScope();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialDraft = loadPortfolioDraftText();

  const [studentId, setStudentIdState] = useState<string>(() => {
    const fromUrl = searchParams.get("student");
    if (fromUrl) return fromUrl;
    if (initialDraft.studentId) return initialDraft.studentId;
    try {
      return localStorage.getItem("teacher_selected_student_id") || "";
    } catch {
      return "";
    }
  });
  const setStudentId = (id: string) => {
    setStudentIdState(id);
    try {
      if (id) localStorage.setItem("teacher_selected_student_id", id);
    } catch {
      // Ignore storage errors
    }
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (id) next.set("student", id);
        else next.delete("student");
        return next;
      },
      { replace: true }
    );
  };

  const [title, setTitle] = useState(() => initialDraft.title || "");
  const [aspectTag, setAspectTag] = useState(() => initialDraft.aspectTag || ASPECT_TAGS[0]);
  const [activityDate, setActivityDate] = useState(
    () => initialDraft.activityDate || new Date().toISOString().slice(0, 10)
  );
  const [description, setDescription] = useState(() => initialDraft.description || "");
  const [includeInReport, setIncludeInReport] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [cropDialogOpen, setCropDialogOpen] = useState(false);
  const [cropTarget, setCropTarget] = useState<{
    src: string;
    fileName: string;
    portfolioItem?: StudentPortfolio;
  } | null>(null);
  const [editingItem, setEditingItem] = useState<StudentPortfolio | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editAspectTag, setEditAspectTag] = useState(ASPECT_TAGS[0]);
  const [editActivityDate, setEditActivityDate] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editIncludeInReport, setEditIncludeInReport] = useState(true);
  const [restoredDraft, setRestoredDraft] = useState(
    Boolean(initialDraft.title || initialDraft.description)
  );

  useEffect(() => {
    savePortfolioDraftText({
      studentId,
      title,
      aspectTag,
      activityDate,
      description,
    });
  }, [studentId, title, aspectTag, activityDate, description]);

  useEffect(() => {
    let active = true;
    void loadPortfolioDraftFiles().then((files) => {
      if (!active || files.length === 0) return;
      const restored = files[0];
      setFile(restored);
      setPreviewUrl(URL.createObjectURL(restored));
      setRestoredDraft(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith("image/")) {
          const pastedFile = item.getAsFile();
          if (pastedFile) {
            setFile(pastedFile);
            setPreviewUrl(URL.createObjectURL(pastedFile));
            void savePortfolioDraftFiles([pastedFile]);
            break;
          }
        }
      }
    };
    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, []);

  useEffect(() => {
    const hasUnsaved = Boolean(file || title.trim() || description.trim());
    if (!hasUnsaved) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [file, title, description]);

  useEffect(() => {
    const preventNav = (e: DragEvent) => {
      e.preventDefault();
    };
    window.addEventListener("dragover", preventNav);
    window.addEventListener("drop", preventNav);
    return () => {
      window.removeEventListener("dragover", preventNav);
      window.removeEventListener("drop", preventNav);
    };
  }, []);

  const { data: setupData } = useQuery({
    queryKey: ["portfolio-setup", isRestrictedTeacher],
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const [studentsRes, classesRes, enrollmentsRes, termRes] = await Promise.all([
        supabase
          .from("students")
          .select("*")
          .eq("status", "active")
          .order("full_name", { ascending: true }),
        supabase.from("classes").select("*").order("name", { ascending: true }),
        supabase.from("enrollments").select("student_id, class_id").eq("status", "active"),
        supabase
          .from("report_terms")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);
      const classes = filterClasses((classesRes.data ?? []) as never[]);
      const students = filterStudents(
        (studentsRes.data ?? []) as Student[],
        enrollmentsRes.data ?? [],
        classes
      );
      return {
        students,
        activeTerm: termRes.data as ReportTerm | null,
      };
    },
  });

  useEffect(() => {
    const list = setupData?.students ?? [];
    if (list.length === 0) return;
    if (!studentId || !list.some((s) => s.id === studentId)) {
      setStudentIdState(list[0].id);
    }
  }, [setupData?.students, studentId]);

  const { data: portfolios = [] } = useQuery({
    queryKey: ["student-portfolios", studentId],
    enabled: Boolean(studentId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("student_portfolios")
        .select("*")
        .eq("student_id", studentId)
        .order("activity_date", { ascending: true, nullsFirst: false })
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as StudentPortfolio[];
    },
  });

  useEffect(() => {
    let active = true;
    const resolveUrls = async () => {
      const entries: Record<string, string> = {};
      for (const p of portfolios) {
        const { data } = await supabase.storage
          .from("student-portfolios")
          .createSignedUrl(p.photo_path, 3600);
        if (data?.signedUrl) entries[p.id] = data.signedUrl;
      }
      if (active) setSignedUrls(entries);
    };
    if (portfolios.length > 0) resolveUrls();
    else setSignedUrls({});
    return () => {
      active = false;
    };
  }, [portfolios]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0] ?? null;
    setFile(selected);
    if (selected) {
      setPreviewUrl(URL.createObjectURL(selected));
      void savePortfolioDraftFiles([selected]);
    } else {
      setPreviewUrl(null);
      void clearPortfolioDraftFiles();
    }
  };

  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (!studentId || !file) {
        throw new Error("Pilih siswa dan foto terlebih dahulu / Select student & photo.");
      }

      const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
      const storagePath = `${studentId}/${Date.now()}_${Math.random()
        .toString(36)
        .slice(2, 8)}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from("student-portfolios")
        .upload(storagePath, file, { upsert: false });

      if (uploadError) throw uploadError;

      const { error: dbError } = await supabase.from("student_portfolios").insert({
        student_id: studentId,
        term_id: setupData?.activeTerm?.id ?? null,
        photo_path: storagePath,
        title: title.trim() || aspectTag || "Kegiatan Siswa",
        aspect_tag: aspectTag || null,
        activity_date: activityDate || null,
        description: description.trim() || null,
        include_in_report: includeInReport,
      });

      if (dbError) throw dbError;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["student-portfolios", studentId] });
      clearPortfolioDraftText();
      void clearPortfolioDraftFiles();
      setRestoredDraft(false);
      setFile(null);
      setPreviewUrl(null);
      setTitle("");
      setDescription("");
      toast({
        title: "Portofolio Diunggah / Portfolio Uploaded",
        description: "Foto berhasil disimpan ke bucket privat.",
      });
    },
    onError: (e: Error) => {
      toast({
        title: "Gagal Mengunggah / Upload Failed",
        description: e.message,
        variant: "destructive",
      });
    },
  });

  const toggleReportVisibility = useMutation({
    mutationFn: async ({ id, next }: { id: string; next: boolean }) => {
      const { error } = await supabase
        .from("student_portfolios")
        .update({ include_in_report: next })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["student-portfolios", studentId] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (item: StudentPortfolio) => {
      await supabase.storage.from("student-portfolios").remove([item.photo_path]);
      const { error } = await supabase
        .from("student_portfolios")
        .delete()
        .eq("id", item.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["student-portfolios", studentId] });
      toast({ title: "Foto Dihapus / Photo Deleted" });
    },
  });

  const openEditDialog = (item: StudentPortfolio) => {
    setEditingItem(item);
    setEditTitle(item.title || "");
    setEditAspectTag(item.aspect_tag || ASPECT_TAGS[0]);
    setEditActivityDate(item.activity_date || (item.created_at ?? "").slice(0, 10));
    setEditDescription(item.description || "");
    setEditIncludeInReport(Boolean(item.include_in_report));
  };

  const updatePortfolioMutation = useMutation({
    mutationFn: async () => {
      if (!editingItem) return;
      const { error } = await supabase
        .from("student_portfolios")
        .update({
          title: editTitle.trim() || editAspectTag || "Kegiatan Siswa",
          aspect_tag: editAspectTag || null,
          activity_date: editActivityDate || null,
          description: editDescription.trim() || null,
          include_in_report: editIncludeInReport,
        })
        .eq("id", editingItem.id);
      if (error) throw error;
    },
    onSuccess: () => {
      setEditingItem(null);
      queryClient.invalidateQueries({ queryKey: ["student-portfolios", studentId] });
      queryClient.invalidateQueries({ queryKey: ["official-report-bundle"] });
      toast({
        title: "Portofolio Diperbarui / Portfolio Updated",
        description: "Perubahan portofolio berhasil disimpan.",
      });
    },
    onError: (e: Error) => {
      toast({
        title: "Gagal Memperbarui / Update Failed",
        description: e.message,
        variant: "destructive",
      });
    },
  });

  return (
    <div className="space-y-6">
      <BilingualHeading
        idText="Portofolio Foto Siswa"
        enText="Student Photo Portfolio"
        subtitleId="Unggah dokumentasi kegiatan anak ke penyimpanan privat"
        subtitleEn="Upload student activity photos to private storage"
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card
          className={`montessori-card transition-colors ${
            isDraggingOver ? "ring-2 ring-teal-500 border-teal-500 bg-teal-50/30" : ""
          }`}
          onDragEnter={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDraggingOver(true);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDraggingOver(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (e.currentTarget === e.target) setIsDraggingOver(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDraggingOver(false);
            const droppedFile = e.dataTransfer?.files?.[0];
            if (droppedFile && droppedFile.type.startsWith("image/")) {
              setFile(droppedFile);
              setPreviewUrl(URL.createObjectURL(droppedFile));
              void savePortfolioDraftFiles([droppedFile]);
            }
          }}
        >
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Camera className="h-4 w-4 text-teal-700" />
              Unggah Foto Baru / Upload Photo
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3.5">
            {restoredDraft && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-teal-200 bg-teal-50/70 px-3 py-2 text-xs text-teal-900">
                <span>Draf isian &amp; foto dipulihkan otomatis</span>
                <button
                  type="button"
                  onClick={() => {
                    clearPortfolioDraftText();
                    void clearPortfolioDraftFiles();
                    setFile(null);
                    setPreviewUrl(null);
                    setTitle("");
                    setDescription("");
                    setRestoredDraft(false);
                  }}
                  className="font-semibold text-teal-700 hover:underline shrink-0"
                >
                  Reset Draf
                </button>
              </div>
            )}
            <div className="space-y-1.5">
              <Label className="text-xs">Siswa / Student *</Label>
              <Select value={studentId} onValueChange={setStudentId}>
                <SelectTrigger className="rounded-xl">
                  <SelectValue placeholder="Pilih siswa..." />
                </SelectTrigger>
                <SelectContent>
                  {(setupData?.students ?? []).map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.full_name} ({s.nis})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <label className="block border-2 border-dashed border-teal-300 bg-teal-50/40 hover:bg-teal-50 transition-colors rounded-2xl p-4 text-center cursor-pointer">
              <input
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
              {previewUrl ? (
                <div className="space-y-2">
                  <img
                    src={previewUrl}
                    alt="Preview"
                    className="w-full h-44 object-contain bg-white rounded-xl"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setCropTarget({
                        src: previewUrl,
                        fileName: file?.name || "photo.jpg",
                      });
                      setCropDialogOpen(true);
                    }}
                    className="rounded-xl border-teal-300 text-teal-800 hover:bg-teal-50 text-xs"
                  >
                    <Crop className="h-3.5 w-3.5 mr-1.5" />
                    Edit / Crop / Putar Foto
                  </Button>
                </div>
              ) : (
                <div className="py-5 space-y-2">
                  <ImagePlus className="h-8 w-8 mx-auto text-teal-600" />
                  <p className="text-xs font-semibold text-teal-900">
                    Ketuk untuk pilih atau ambil foto
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Tap to choose or capture photo
                  </p>
                </div>
              )}
            </label>

            <div className="space-y-1.5">
              <Label className="text-xs">Judul Kegiatan / Title *</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Merangkai huruf hijaiyah..."
                className="rounded-xl text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1.5">
                <Label className="text-xs">Aspek / Aspect Tag</Label>
                <Select value={aspectTag} onValueChange={setAspectTag}>
                  <SelectTrigger className="rounded-xl text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ASPECT_TAGS.map((tag) => (
                      <SelectItem key={tag} value={tag}>
                        {tag}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Tanggal / Activity Date</Label>
                <Input
                  type="date"
                  value={activityDate}
                  onChange={(e) => setActivityDate(e.target.value)}
                  className="rounded-xl text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Deskripsi / Description</Label>
              <Textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Deskripsi singkat capaian anak pada kegiatan ini..."
                className="rounded-xl text-xs"
              />
            </div>

            <div className="flex items-center justify-between rounded-xl border border-slate-200 p-3">
              <div>
                <p className="text-xs font-semibold text-slate-800">
                  Tampilkan di Rapor / Include in Report
                </p>
              </div>
              <Switch
                checked={includeInReport}
                onCheckedChange={setIncludeInReport}
              />
            </div>

            <Button
              type="button"
              onClick={() => uploadMutation.mutate()}
              disabled={uploadMutation.isPending || !file || !studentId}
              className="w-full rounded-xl bg-teal-600 hover:bg-teal-700 text-white"
            >
              {uploadMutation.isPending ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Upload className="h-4 w-4 mr-2" />
              )}
              Unggah ke Portofolio / Upload
            </Button>
          </CardContent>
        </Card>

        <Card className="montessori-card lg:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">
              Galeri Portofolio Siswa / Student Gallery ({portfolios.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {portfolios.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                Belum ada foto portofolio untuk siswa ini / No portfolio photos yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {portfolios.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-slate-200 overflow-hidden bg-white flex flex-col"
                  >
                    <div className="aspect-video bg-slate-100 relative">
                      {signedUrls[item.id] ? (
                        <img
                          src={signedUrls[item.id]}
                          alt={item.title || "Portfolio"}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">
                          Memuat foto...
                        </div>
                      )}
                    </div>
                    <div className="p-3.5 space-y-2 flex-1 flex flex-col justify-between">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <Badge
                            variant="outline"
                            className="text-[10px] border-teal-200 bg-teal-50 text-teal-800"
                          >
                            {item.aspect_tag || "Portofolio"}
                          </Badge>
                          <span className="text-[10px] text-slate-400">
                            {item.activity_date || (item.created_at ?? "").slice(0, 10)}
                          </span>
                        </div>
                        <p className="text-xs font-bold text-slate-900">
                          {item.title || "Kegiatan Siswa"}
                        </p>
                        {item.description && (
                          <p className="text-[11px] text-slate-500 line-clamp-2">
                            {item.description}
                          </p>
                        )}
                      </div>

                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Switch
                            checked={Boolean(item.include_in_report)}
                            onCheckedChange={(checked) =>
                              toggleReportVisibility.mutate({
                                id: item.id,
                                next: checked,
                              })
                            }
                          />
                          <span className="text-[11px] text-slate-600">
                            Tampil di Rapor
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          {signedUrls[item.id] && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              title="Edit / Crop / Putar Foto"
                              onClick={() => {
                                setCropTarget({
                                  src: signedUrls[item.id],
                                  fileName: `${item.title || "portfolio"}.jpg`,
                                  portfolioItem: item,
                                });
                                setCropDialogOpen(true);
                              }}
                              className="text-teal-700 hover:bg-teal-50 rounded-xl h-8 px-2"
                            >
                              <Crop className="h-4 w-4" />
                            </Button>
                          )}
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            title="Edit detail portofolio"
                            onClick={() => openEditDialog(item)}
                            className="text-slate-700 hover:bg-slate-100 rounded-xl h-8 px-2"
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => deleteMutation.mutate(item)}
                            className="text-red-600 hover:bg-red-50 rounded-xl h-8 px-2"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <ImageCropRotateDialog
        open={cropDialogOpen}
        onOpenChange={(open) => {
          setCropDialogOpen(open);
          if (!open) setCropTarget(null);
        }}
        imageSrc={cropTarget?.src ?? null}
        fileName={cropTarget?.fileName}
        onApply={async (editedFile) => {
          if (!cropTarget?.portfolioItem) {
            setFile(editedFile);
            setPreviewUrl(URL.createObjectURL(editedFile));
            void savePortfolioDraftFiles([editedFile]);
            toast({ title: "Foto berhasil di-crop / diputar" });
            return;
          }

          const targetItem = cropTarget.portfolioItem;
          const newPath = `${targetItem.student_id}/${Date.now()}_${Math.random()
            .toString(36)
            .slice(2, 8)}.jpg`;
          const { error: upErr } = await supabase.storage
            .from("student-portfolios")
            .upload(newPath, editedFile, { upsert: false });
          if (upErr) {
            toast({
              title: "Gagal mengunggah foto hasil edit",
              description: upErr.message,
              variant: "destructive",
            });
            return;
          }
          const { error: dbErr } = await supabase
            .from("student_portfolios")
            .update({ photo_path: newPath })
            .eq("id", targetItem.id);
          if (dbErr) {
            toast({
              title: "Gagal memperbarui foto",
              description: dbErr.message,
              variant: "destructive",
            });
            return;
          }
          await supabase.storage.from("student-portfolios").remove([targetItem.photo_path]);
          queryClient.invalidateQueries({ queryKey: ["student-portfolios", studentId] });
          queryClient.invalidateQueries({ queryKey: ["official-report-bundle"] });
          toast({ title: "Foto portofolio berhasil diperbarui" });
        }}
      />

      <Dialog
        open={Boolean(editingItem)}
        onOpenChange={(open) => {
          if (!open) setEditingItem(null);
        }}
      >
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900">
              Edit Portofolio / <span className="italic font-normal">Edit Portfolio</span>
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <div className="space-y-1.5">
              <Label className="text-xs">Judul Kegiatan / Activity Title</Label>
              <Input
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                placeholder="Contoh: Meronce manik-manik"
                className="rounded-xl"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Aspek / Aspect Tag</Label>
              <Select value={editAspectTag} onValueChange={setEditAspectTag}>
                <SelectTrigger className="rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(!ASPECT_TAGS.includes(editAspectTag) && editAspectTag
                    ? [editAspectTag, ...ASPECT_TAGS]
                    : ASPECT_TAGS
                  ).map((tag) => (
                    <SelectItem key={tag} value={tag}>
                      {tag}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Tanggal Kegiatan / Activity Date</Label>
              <Input
                type="date"
                value={editActivityDate}
                onChange={(e) => setEditActivityDate(e.target.value)}
                className="rounded-xl"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Deskripsi / Caption</Label>
              <Textarea
                rows={3}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                placeholder="Ceritakan proses atau pencapaian ananda..."
                className="rounded-xl"
              />
            </div>
            <div className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2">
              <Label className="text-xs font-medium text-slate-700">
                Tampil di Rapor / Include in Report
              </Label>
              <Switch
                checked={editIncludeInReport}
                onCheckedChange={setEditIncludeInReport}
              />
            </div>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditingItem(null)}
              className="rounded-xl"
            >
              Batal
            </Button>
            <Button
              type="button"
              disabled={updatePortfolioMutation.isPending}
              onClick={() => updatePortfolioMutation.mutate()}
              className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white"
            >
              {updatePortfolioMutation.isPending && (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              )}
              Simpan Perubahan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
