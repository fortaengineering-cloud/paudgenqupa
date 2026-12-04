import { useEffect, useState } from "react";
import { Camera, Loader2, Save } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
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
import { Textarea } from "@/components/ui/textarea";
import type { Student } from "@/types/database";

interface EditChildBiodataDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  student: Student | null;
  onSaved: () => void;
}

export default function EditChildBiodataDialog({
  open,
  onOpenChange,
  student,
  onSaved,
}: EditChildBiodataDialogProps) {
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  const [form, setForm] = useState({
    full_name: "",
    nickname: "",
    gender: "Laki-Laki",
    birth_place: "",
    birth_date: "",
    address: "",
    nikAnak: "",
    statusAnak: "Anak Kandung",
    anakKe: "",
    jumlahSaudara: "",
    namaAyah: "",
    pekerjaanAyah: "",
    telpAyah: "",
    namaIbu: "",
    pekerjaanIbu: "",
    telpIbu: "",
  });

  useEffect(() => {
    if (!student) return;
    const meta = (student.metadata ?? {}) as Record<string, unknown>;
    const str = (v: unknown) => (typeof v === "string" ? v : v != null ? String(v) : "");

    setForm({
      full_name: student.full_name || "",
      nickname: student.nickname || str(meta.namaPanggilan),
      gender:
        student.gender?.toLowerCase().startsWith("p") ||
        student.gender?.toLowerCase() === "female"
          ? "Perempuan"
          : "Laki-Laki",
      birth_place: student.birth_place || "",
      birth_date: student.birth_date || "",
      address: student.address || str(meta.alamat),
      nikAnak: str(meta.nikAnak),
      statusAnak: str(meta.statusAnak) || "Anak Kandung",
      anakKe: str(meta.anakKe),
      jumlahSaudara: str(meta.jumlahSaudara),
      namaAyah: str(meta.namaAyah),
      pekerjaanAyah: str(meta.pekerjaanAyah),
      telpAyah: str(meta.telpAyah),
      namaIbu: str(meta.namaIbu),
      pekerjaanIbu: str(meta.pekerjaanIbu),
      telpIbu: str(meta.telpIbu),
    });

    setPhotoFile(null);
    if (student.photo_url) {
      if (student.photo_url.startsWith("http")) {
        setPhotoPreview(student.photo_url);
      } else {
        supabase.storage
          .from("student-portfolios")
          .createSignedUrl(student.photo_url, 3600)
          .then(({ data }) => {
            if (data?.signedUrl) setPhotoPreview(data.signedUrl);
          });
      }
    } else {
      setPhotoPreview(null);
    }
  }, [student, open]);

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null;
    setPhotoFile(f);
    if (f) {
      setPhotoPreview(URL.createObjectURL(f));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!student) return;
    setSaving(true);
    try {
      let nextPhotoPath = student.photo_url;
      if (photoFile) {
        const ext = photoFile.name.split(".").pop()?.toLowerCase() || "jpg";
        const path = `profile-photos/${student.id}/foto_4x6_${Date.now()}.${ext}`;
        const { error: uploadErr } = await supabase.storage
          .from("student-portfolios")
          .upload(path, photoFile, { upsert: true });
        if (uploadErr) throw uploadErr;
        nextPhotoPath = path;
      }

      const prevMeta = (student.metadata ?? {}) as Record<string, unknown>;
      const nextMetadata = {
        ...prevMeta,
        namaPanggilan: form.nickname.trim(),
        nikAnak: form.nikAnak.trim(),
        statusAnak: form.statusAnak.trim() || "Anak Kandung",
        anakKe: form.anakKe.trim(),
        jumlahSaudara: form.jumlahSaudara.trim(),
        alamat: form.address.trim(),
        namaAyah: form.namaAyah.trim(),
        pekerjaanAyah: form.pekerjaanAyah.trim(),
        telpAyah: form.telpAyah.trim(),
        namaIbu: form.namaIbu.trim(),
        pekerjaanIbu: form.pekerjaanIbu.trim(),
        telpIbu: form.telpIbu.trim(),
      };

      const { error } = await supabase
        .from("students")
        .update({
          full_name: form.full_name.trim(),
          nickname: form.nickname.trim() || null,
          gender: form.gender,
          birth_place: form.birth_place.trim() || null,
          birth_date: form.birth_date || null,
          address: form.address.trim() || null,
          photo_url: nextPhotoPath,
          metadata: nextMetadata as never,
        })
        .eq("id", student.id);

      if (error) throw error;

      toast({
        title: "Biodata Tersimpan / Biodata Saved",
        description: "Data diri dan foto 4x6 ananda berhasil diperbarui untuk rapor.",
      });
      onSaved();
      onOpenChange(false);
    } catch (err: unknown) {
      console.error("[EditChildBiodataDialog] Error:", err);
      toast({
        title: "Gagal menyimpan / Save failed",
        description: err instanceof Error ? err.message : "Terjadi kesalahan.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl rounded-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            Lengkapi Biodata &amp; Foto 4x6 Ananda /{" "}
            <span className="italic font-normal text-teal-700">Edit Student Biodata</span>
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Upload Foto 4x6 */}
          <div className="flex flex-col sm:flex-row items-center gap-4 p-4 rounded-2xl bg-[#FAF8F3] border border-teal-900/10">
            <div className="w-24 h-32 rounded-xl border border-teal-200 bg-white overflow-hidden flex items-center justify-center shrink-0">
              {photoPreview ? (
                <img
                  src={photoPreview}
                  alt="Preview Foto 4x6"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-[11px] text-slate-400 text-center px-2">
                  Pas Foto 4x6
                </span>
              )}
            </div>
            <div className="space-y-2 text-center sm:text-left">
              <p className="text-sm font-bold text-slate-900">
                Upload Pas Foto 4x6 Ananda
              </p>
              <p className="text-xs text-slate-500">
                Gunakan foto resmi atau rapi ukuran 4x6 (rasio potret) agar tampil baik di rapor.
              </p>
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer">
                <Camera className="h-4 w-4" />
                Pilih Foto 4x6 / Choose Photo
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoChange}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Nama Lengkap / Full Name *</Label>
              <Input
                value={form.full_name}
                onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))}
                required
                className="rounded-xl"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Nama Panggilan / Nickname</Label>
              <Input
                value={form.nickname}
                onChange={(e) => setForm((f) => ({ ...f, nickname: e.target.value }))}
                className="rounded-xl"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Jenis Kelamin / Gender</Label>
              <Select
                value={form.gender}
                onValueChange={(v) => setForm((f) => ({ ...f, gender: v }))}
              >
                <SelectTrigger className="rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Laki-Laki">Laki-Laki</SelectItem>
                  <SelectItem value="Perempuan">Perempuan</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">NIK Anak</Label>
              <Input
                value={form.nikAnak}
                onChange={(e) => setForm((f) => ({ ...f, nikAnak: e.target.value }))}
                className="rounded-xl"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Tempat Lahir / Birth Place</Label>
              <Input
                value={form.birth_place}
                onChange={(e) => setForm((f) => ({ ...f, birth_place: e.target.value }))}
                className="rounded-xl"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Tanggal Lahir / Birth Date</Label>
              <Input
                type="date"
                value={form.birth_date}
                onChange={(e) => setForm((f) => ({ ...f, birth_date: e.target.value }))}
                className="rounded-xl"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Status Anak</Label>
              <Input
                value={form.statusAnak}
                onChange={(e) => setForm((f) => ({ ...f, statusAnak: e.target.value }))}
                placeholder="Anak Kandung"
                className="rounded-xl"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-xs">Anak Ke-</Label>
                <Input
                  type="number"
                  min={1}
                  value={form.anakKe}
                  onChange={(e) => setForm((f) => ({ ...f, anakKe: e.target.value }))}
                  placeholder="1"
                  className="rounded-xl"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Jumlah Saudara Kandung</Label>
                <Input
                  type="number"
                  min={0}
                  value={form.jumlahSaudara}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, jumlahSaudara: e.target.value }))
                  }
                  placeholder="2"
                  className="rounded-xl"
                />
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Alamat Domisili Lengkap / Full Address</Label>
            <Textarea
              rows={2}
              value={form.address}
              onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
              className="rounded-xl"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <div className="space-y-2">
              <p className="text-xs font-bold text-teal-800">Data Ayah Kandung</p>
              <Input
                placeholder="Nama Ayah"
                value={form.namaAyah}
                onChange={(e) => setForm((f) => ({ ...f, namaAyah: e.target.value }))}
                className="rounded-xl text-xs"
              />
              <Input
                placeholder="Pekerjaan Ayah"
                value={form.pekerjaanAyah}
                onChange={(e) => setForm((f) => ({ ...f, pekerjaanAyah: e.target.value }))}
                className="rounded-xl text-xs"
              />
              <Input
                placeholder="No. WA Ayah"
                value={form.telpAyah}
                onChange={(e) => setForm((f) => ({ ...f, telpAyah: e.target.value }))}
                className="rounded-xl text-xs"
              />
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold text-teal-800">Data Ibu Kandung</p>
              <Input
                placeholder="Nama Ibu"
                value={form.namaIbu}
                onChange={(e) => setForm((f) => ({ ...f, namaIbu: e.target.value }))}
                className="rounded-xl text-xs"
              />
              <Input
                placeholder="Pekerjaan Ibu"
                value={form.pekerjaanIbu}
                onChange={(e) => setForm((f) => ({ ...f, pekerjaanIbu: e.target.value }))}
                className="rounded-xl text-xs"
              />
              <Input
                placeholder="No. WA Ibu"
                value={form.telpIbu}
                onChange={(e) => setForm((f) => ({ ...f, telpIbu: e.target.value }))}
                className="rounded-xl text-xs"
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="rounded-xl"
            >
              Batal
            </Button>
            <Button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Save className="h-4 w-4 mr-2" />
              )}
              Simpan Biodata &amp; Foto
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
