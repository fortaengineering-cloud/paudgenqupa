import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import {
  Camera,
  Check,
  Edit2,
  Loader2,
  MapPin,
  Phone,
  Briefcase,
  User,
  Users,
  X,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useParentChildren } from "@/hooks/useParentChildren";
import { toast } from "@/hooks/use-toast";
import { formatGenderFull } from "@/lib/utils";
import { BilingualHeading } from "@/components/shared/BilingualHeading";
import { StudentAvatar } from "@/components/shared/StudentAvatar";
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

interface GuardianRow {
  id: string;
  full_name: string;
  phone: string | null;
  occupation: string | null;
  address: string | null;
}

interface LinkedGuardian {
  linkId: string;
  relation: string | null;
  is_primary: boolean | null;
  guardian: GuardianRow;
}

interface StudentFormState {
  full_name: string;
  nickname: string;
  gender: string;
  birth_place: string;
  birth_date: string;
  address: string;
}

export default function ParentBiodataPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const {
    children,
    selectedChild,
    selectedChildId,
    setSelectedChildId,
    isLoading: loadingChildren,
  } = useParentChildren();

  const [isEditing, setIsEditing] = useState(() => searchParams.get("edit") === "1");
  const [saving, setSaving] = useState(false);

  const [studentForm, setStudentForm] = useState<StudentFormState>({
    full_name: "",
    nickname: "",
    gender: "L",
    birth_place: "",
    birth_date: "",
    address: "",
  });

  const [guardianForms, setGuardianForms] = useState<Record<string, GuardianRow>>({});
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  const { data: linkedGuardians = [], isLoading: loadingGuardians } = useQuery({
    queryKey: ["parent-biodata-guardians", selectedChild?.id],
    enabled: Boolean(selectedChild?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("student_guardians")
        .select("id, is_primary, guardian:guardians(id, full_name, phone, occupation, address)")
        .eq("student_id", selectedChild!.id);
      if (error) throw error;
      return (data ?? [])
        .map((row) => {
          const g = (row as unknown as { guardian: GuardianRow | null }).guardian;
          if (!g) return null;
          return {
            linkId: row.id as string,
            relation: null,
            is_primary: (row.is_primary as boolean | null) ?? null,
            guardian: g,
          };
        })
        .filter((x): x is LinkedGuardian => Boolean(x));
    },
  });

  const syncFormsFromData = () => {
    if (!selectedChild) return;
    const meta = (selectedChild.metadata ?? {}) as Record<string, unknown>;
    const str = (v: unknown) => (typeof v === "string" ? v : v != null ? String(v) : "");

    setStudentForm({
      full_name: selectedChild.full_name || "",
      nickname: selectedChild.nickname || str(meta.namaPanggilan),
      gender: selectedChild.gender || "L",
      birth_place: selectedChild.birth_place || "",
      birth_date: selectedChild.birth_date || "",
      address: selectedChild.address || str(meta.alamat),
    });
    const map: Record<string, GuardianRow> = {};
    for (const item of linkedGuardians) {
      map[item.guardian.id] = {
        id: item.guardian.id,
        full_name: item.guardian.full_name || "",
        phone: item.guardian.phone || "",
        occupation: item.guardian.occupation || "",
        address: item.guardian.address || "",
      };
    }
    setGuardianForms(map);
    setPhotoFile(null);
    setPhotoPreview(null);
  };

  useEffect(() => {
    syncFormsFromData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedChild, linkedGuardians]);

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const handleCancel = () => {
    syncFormsFromData();
    setIsEditing(false);
    if (searchParams.get("edit")) {
      searchParams.delete("edit");
      setSearchParams(searchParams, { replace: true });
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedChild) return;
    if (!studentForm.full_name.trim()) {
      toast({
        title: "Nama lengkap wajib diisi / Full name is required",
        variant: "destructive",
      });
      return;
    }

    setSaving(true);
    try {
      let nextPhotoPath = selectedChild.photo_url;
      if (photoFile) {
        const ext = photoFile.name.split(".").pop()?.toLowerCase() || "jpg";
        const path = `profile-photos/${selectedChild.id}/foto_4x6_${Date.now()}.${ext}`;
        const { error: uploadErr } = await supabase.storage
          .from("student-portfolios")
          .upload(path, photoFile, { upsert: true });
        if (uploadErr) throw uploadErr;
        nextPhotoPath = path;
      }

      const prevMeta = (selectedChild.metadata ?? {}) as Record<string, unknown>;
      const nextMetadata = {
        ...prevMeta,
        namaPanggilan: studentForm.nickname.trim(),
        alamat: studentForm.address.trim(),
      };

      const { error: studentErr } = await supabase
        .from("students")
        .update({
          full_name: studentForm.full_name.trim(),
          nickname: studentForm.nickname.trim() || null,
          gender: studentForm.gender,
          birth_place: studentForm.birth_place.trim() || null,
          birth_date: studentForm.birth_date || null,
          address: studentForm.address.trim() || null,
          photo_url: nextPhotoPath,
          metadata: nextMetadata as never,
        })
        .eq("id", selectedChild.id);

      if (studentErr) throw studentErr;

      // Update linked guardians
      const guardianUpdates = Object.values(guardianForms).map((g) =>
        supabase
          .from("guardians")
          .update({
            full_name: g.full_name.trim(),
            phone: g.phone?.trim() || null,
            occupation: g.occupation?.trim() || null,
            address: g.address?.trim() || null,
          })
          .eq("id", g.id)
      );

      if (guardianUpdates.length > 0) {
        const results = await Promise.all(guardianUpdates);
        const firstErr = results.find((r) => r.error)?.error;
        if (firstErr) throw firstErr;
      }

      await queryClient.refetchQueries({ queryKey: ["parent-linked-children"] });
      await queryClient.refetchQueries({
        queryKey: ["parent-biodata-guardians", selectedChild.id],
      });

      toast({
        title: "Biodata Tersimpan / Biodata Saved",
        description: "Data siswa dan orang tua berhasil diperbarui.",
      });
      setIsEditing(false);
      if (searchParams.get("edit")) {
        searchParams.delete("edit");
        setSearchParams(searchParams, { replace: true });
      }
    } catch (err) {
      toast({
        title: "Gagal menyimpan / Save failed",
        description: err instanceof Error ? err.message : "Terjadi kesalahan.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  if (loadingChildren) {
    return (
      <div className="py-16 flex items-center justify-center text-slate-500 text-sm">
        <Loader2 className="h-5 w-5 animate-spin mr-2 text-teal-600" />
        Memuat biodata ananda...
      </div>
    );
  }

  if (!selectedChild) {
    return (
      <Card className="montessori-card">
        <CardContent className="p-8 text-center text-sm text-slate-500">
          Belum ada data anak yang terhubung dengan akun ini.
        </CardContent>
      </Card>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <BilingualHeading
          idText="Biodata & Profil Ananda"
          enText="Student Profile & Biodata"
          subtitleId="Lihat dan perbarui identitas ananda serta data orang tua/wali"
          subtitleEn="View and update student identity and parent/guardian details"
        />

        <div className="flex flex-wrap items-center gap-2">
          {children.length > 1 && (
            <Select
              value={selectedChildId}
              onValueChange={(val) => {
                setSelectedChildId(val);
                setIsEditing(false);
              }}
              disabled={isEditing}
            >
              <SelectTrigger className="w-[210px] rounded-xl bg-white border-teal-200">
                <SelectValue placeholder="Pilih Ananda" />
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

          {!isEditing ? (
            <Button
              type="button"
              onClick={() => setIsEditing(true)}
              className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white"
            >
              <Edit2 className="h-4 w-4 mr-1.5" />
              Edit Biodata
            </Button>
          ) : (
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={handleCancel}
                disabled={saving}
                className="rounded-xl"
              >
                <X className="h-4 w-4 mr-1.5" />
                Batal / Cancel
              </Button>
              <Button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                ) : (
                  <Check className="h-4 w-4 mr-1.5" />
                )}
                Simpan / Save
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Student Identity & 4x6 Photo */}
      <Card className="montessori-card overflow-hidden">
        <CardHeader className="pb-3 border-b border-slate-100 bg-teal-50/40">
          <CardTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
            <User className="h-4 w-4 text-teal-600" />
            <span>
              Identitas Siswa / <span className="italic font-normal text-slate-600">Student Identity</span>
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-5 sm:p-6">
          <div className="flex flex-col md:flex-row gap-6">
            {/* 4x6 Photo */}
            <div className="flex flex-col items-center gap-3 shrink-0">
              <div className="w-32 h-44 rounded-2xl border-2 border-teal-200 bg-slate-50 overflow-hidden flex items-center justify-center shadow-sm">
                {photoPreview ? (
                  <img
                    src={photoPreview}
                    alt={selectedChild.full_name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <StudentAvatar
                    photoUrl={selectedChild.photo_url}
                    name={selectedChild.full_name}
                    className="w-full h-full rounded-none text-2xl"
                  />
                )}
              </div>
              <span className="text-[11px] font-medium text-slate-500">
                Pas Foto 4×6
              </span>
              {isEditing && (
                <label className="cursor-pointer">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoChange}
                    className="hidden"
                  />
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-teal-200 bg-teal-50 text-teal-800 text-xs font-semibold hover:bg-teal-100 transition-colors">
                    <Camera className="h-3.5 w-3.5" />
                    Ganti Foto 4×6
                  </span>
                </label>
              )}
            </div>

            {/* Student Fields */}
            <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs text-slate-500">Nama Lengkap / Full Name</Label>
                {isEditing ? (
                  <Input
                    value={studentForm.full_name}
                    onChange={(e) =>
                      setStudentForm((f) => ({ ...f, full_name: e.target.value }))
                    }
                    className="rounded-xl"
                    required
                  />
                ) : (
                  <p className="text-sm font-semibold text-slate-900">
                    {selectedChild.full_name}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs text-slate-500">Nama Panggilan / Nickname</Label>
                {isEditing ? (
                  <Input
                    value={studentForm.nickname}
                    onChange={(e) =>
                      setStudentForm((f) => ({ ...f, nickname: e.target.value }))
                    }
                    className="rounded-xl"
                  />
                ) : (
                  <p className="text-sm font-medium text-slate-800">
                    {selectedChild.nickname || "-"}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs text-slate-500">
                  NIS <span className="text-[10px] text-slate-400">(Read-only)</span>
                </Label>
                {isEditing ? (
                  <Input
                    value={selectedChild.nis || "-"}
                    disabled
                    className="rounded-xl bg-slate-100 text-slate-500 cursor-not-allowed"
                  />
                ) : (
                  <p className="text-sm font-mono font-semibold text-slate-800">
                    {selectedChild.nis || "-"}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs text-slate-500">Jenis Kelamin / Gender</Label>
                {isEditing ? (
                  <Select
                    value={studentForm.gender}
                    onValueChange={(val) =>
                      setStudentForm((f) => ({ ...f, gender: val }))
                    }
                  >
                    <SelectTrigger className="rounded-xl">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="L">Laki-laki / Male</SelectItem>
                      <SelectItem value="P">Perempuan / Female</SelectItem>
                    </SelectContent>
                  </Select>
                ) : (
                  <p className="text-sm font-medium text-slate-800">
                    {formatGenderFull(selectedChild.gender)}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs text-slate-500">Tempat Lahir / Birth Place</Label>
                {isEditing ? (
                  <Input
                    value={studentForm.birth_place}
                    onChange={(e) =>
                      setStudentForm((f) => ({ ...f, birth_place: e.target.value }))
                    }
                    className="rounded-xl"
                  />
                ) : (
                  <p className="text-sm font-medium text-slate-800">
                    {selectedChild.birth_place || "-"}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs text-slate-500">Tanggal Lahir / Birth Date</Label>
                {isEditing ? (
                  <Input
                    type="date"
                    value={studentForm.birth_date}
                    onChange={(e) =>
                      setStudentForm((f) => ({ ...f, birth_date: e.target.value }))
                    }
                    className="rounded-xl"
                  />
                ) : (
                  <p className="text-sm font-medium text-slate-800">
                    {selectedChild.birth_date || "-"}
                  </p>
                )}
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs text-slate-500">Alamat / Address</Label>
                {isEditing ? (
                  <Textarea
                    rows={2}
                    value={studentForm.address}
                    onChange={(e) =>
                      setStudentForm((f) => ({ ...f, address: e.target.value }))
                    }
                    className="rounded-xl"
                  />
                ) : (
                  <p className="text-sm font-medium text-slate-800 flex items-start gap-1.5">
                    <MapPin className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                    <span>{selectedChild.address || "-"}</span>
                  </p>
                )}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Guardians / Parents Data */}
      <Card className="montessori-card overflow-hidden">
        <CardHeader className="pb-3 border-b border-slate-100 bg-amber-50/40">
          <CardTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Users className="h-4 w-4 text-amber-600" />
            <span>
              Data Orang Tua / Wali /{" "}
              <span className="italic font-normal text-slate-600">Parents &amp; Guardians</span>
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-5 sm:p-6">
          {loadingGuardians ? (
            <div className="py-6 flex items-center justify-center text-slate-500 text-sm">
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
              Memuat data orang tua/wali...
            </div>
          ) : linkedGuardians.length === 0 ? (
            <p className="text-sm text-slate-500">
              Belum ada data orang tua/wali yang terhubung.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {linkedGuardians.map((item) => {
                const g = guardianForms[item.guardian.id] ?? item.guardian;
                return (
                  <div
                    key={item.linkId}
                    className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Badge
                        variant="outline"
                        className="bg-teal-50 text-teal-800 border-teal-200 capitalize"
                      >
                        {item.relation || "Wali"}
                      </Badge>
                      {item.is_primary && (
                        <Badge className="bg-amber-100 text-amber-800 border-0 text-[10px]">
                          Kontak Utama
                        </Badge>
                      )}
                    </div>

                    <div className="space-y-1">
                      <Label className="text-xs text-slate-500">Nama Lengkap</Label>
                      {isEditing ? (
                        <Input
                          value={g.full_name}
                          onChange={(e) =>
                            setGuardianForms((prev) => ({
                              ...prev,
                              [g.id]: { ...g, full_name: e.target.value },
                            }))
                          }
                          className="rounded-xl"
                        />
                      ) : (
                        <p className="text-sm font-bold text-slate-900">
                          {g.full_name || "-"}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1">
                      <Label className="text-xs text-slate-500">No. WA / Telepon</Label>
                      {isEditing ? (
                        <Input
                          value={g.phone ?? ""}
                          onChange={(e) =>
                            setGuardianForms((prev) => ({
                              ...prev,
                              [g.id]: { ...g, phone: e.target.value },
                            }))
                          }
                          className="rounded-xl"
                        />
                      ) : (
                        <p className="text-sm text-slate-700 flex items-center gap-1.5">
                          <Phone className="h-3.5 w-3.5 text-slate-400" />
                          <span>{g.phone || "-"}</span>
                        </p>
                      )}
                    </div>

                    <div className="space-y-1">
                      <Label className="text-xs text-slate-500">Pekerjaan / Occupation</Label>
                      {isEditing ? (
                        <Input
                          value={g.occupation ?? ""}
                          onChange={(e) =>
                            setGuardianForms((prev) => ({
                              ...prev,
                              [g.id]: { ...g, occupation: e.target.value },
                            }))
                          }
                          className="rounded-xl"
                        />
                      ) : (
                        <p className="text-sm text-slate-700 flex items-center gap-1.5">
                          <Briefcase className="h-3.5 w-3.5 text-slate-400" />
                          <span>{g.occupation || "-"}</span>
                        </p>
                      )}
                    </div>

                    <div className="space-y-1">
                      <Label className="text-xs text-slate-500">Alamat / Address</Label>
                      {isEditing ? (
                        <Textarea
                          rows={2}
                          value={g.address ?? ""}
                          onChange={(e) =>
                            setGuardianForms((prev) => ({
                              ...prev,
                              [g.id]: { ...g, address: e.target.value },
                            }))
                          }
                          className="rounded-xl"
                        />
                      ) : (
                        <p className="text-sm text-slate-700 flex items-start gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" />
                          <span>{g.address || "-"}</span>
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </form>
  );
}
