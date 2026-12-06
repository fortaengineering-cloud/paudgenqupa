import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, Loader2, Save } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { BilingualHeading } from "@/components/shared/BilingualHeading";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface SchoolProfileForm {
  id?: string;
  school_name: string;
  npsn: string;
  address: string;
  village: string;
  district: string;
  regency: string;
  province: string;
  postal_code: string;
  phone: string;
  email: string;
  website: string;
  principal_name: string;
  principal_nip: string;
}

export const DEFAULT_SCHOOL_PROFILE: SchoolProfileForm = {
  school_name: "TK/PAUD Tunas GenQuPa",
  npsn: "-",
  address: "Perumahan Mutiara NIMS Blok B6",
  village: "Saruni",
  district: "Majasari",
  regency: "Pandeglang",
  province: "Banten",
  postal_code: "",
  phone: "",
  email: "info@tunas.genqupa.com",
  website: "tunas.genqupa.com",
  principal_name: "Ayi Jabaruti, S.E.",
  principal_nip: "",
};

export default function AdminSchoolProfilePage() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<SchoolProfileForm>(DEFAULT_SCHOOL_PROFILE);
  const [saving, setSaving] = useState(false);

  const { data: existing, isLoading } = useQuery({
    queryKey: ["school-profile"],
    queryFn: async () => {
      const { data, error } = await (supabase as unknown as {
        from: (t: string) => {
          select: (c: string) => {
            limit: (n: number) => {
              maybeSingle: () => Promise<{ data: SchoolProfileForm | null; error: unknown }>;
            };
          };
        };
      })
        .from("school_profile")
        .select("*")
        .limit(1)
        .maybeSingle();
      if (error) return null;
      return data;
    },
  });

  useEffect(() => {
    if (existing) {
      setForm({
        ...DEFAULT_SCHOOL_PROFILE,
        ...existing,
        npsn: existing.npsn ?? "-",
        postal_code: existing.postal_code ?? "",
        phone: existing.phone ?? "",
        email: existing.email ?? "",
        principal_nip: existing.principal_nip ?? "",
      });
    }
  }, [existing]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        school_name: form.school_name.trim() || DEFAULT_SCHOOL_PROFILE.school_name,
        npsn: form.npsn.trim() || "-",
        address: form.address.trim(),
        village: form.village.trim(),
        district: form.district.trim(),
        regency: form.regency.trim(),
        province: form.province.trim(),
        postal_code: form.postal_code.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        website: form.website.trim(),
        principal_name: form.principal_name.trim() || DEFAULT_SCHOOL_PROFILE.principal_name,
        principal_nip: form.principal_nip.trim() || null,
        updated_at: new Date().toISOString(),
      };

      const table = (supabase as unknown as {
        from: (t: string) => {
          update: (v: unknown) => { eq: (k: string, val: string) => Promise<{ error: Error | null }> };
          insert: (v: unknown) => Promise<{ error: Error | null }>;
        };
      }).from("school_profile");

      const { error } = existing?.id
        ? await table.update(payload).eq("id", existing.id)
        : await table.insert(payload);

      if (error) throw error;

      await queryClient.invalidateQueries({ queryKey: ["school-profile"] });
      toast({
        title: "Profil Sekolah Tersimpan / School Profile Saved",
        description: "Data identitas sekolah berhasil diperbarui.",
      });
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

  return (
    <div className="space-y-6">
      <BilingualHeading
        idText="Profil Sekolah"
        enText="School Profile"
        subtitleId="Kelola identitas satuan pendidikan yang tampil di halaman depan rapor PDF"
        subtitleEn="Manage school identity displayed on the report card PDF"
      />

      <Card className="montessori-card">
        <CardHeader className="pb-3 border-b border-slate-100">
          <CardTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Building2 className="h-4 w-4 text-teal-600" />
            Identitas Satuan Pendidikan
          </CardTitle>
        </CardHeader>
        <CardContent className="p-5 sm:p-6">
          {isLoading ? (
            <div className="py-8 flex items-center justify-center text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin mr-2 text-teal-600" />
              Memuat profil sekolah...
            </div>
          ) : (
            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Nama Sekolah / School Name</Label>
                  <Input
                    value={form.school_name}
                    onChange={(e) => setForm((f) => ({ ...f, school_name: e.target.value }))}
                    className="rounded-xl"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>NPSN</Label>
                  <Input
                    value={form.npsn}
                    onChange={(e) => setForm((f) => ({ ...f, npsn: e.target.value }))}
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Alamat / Street Address</Label>
                  <Input
                    value={form.address}
                    onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Desa / Kelurahan</Label>
                  <Input
                    value={form.village}
                    onChange={(e) => setForm((f) => ({ ...f, village: e.target.value }))}
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Kecamatan</Label>
                  <Input
                    value={form.district}
                    onChange={(e) => setForm((f) => ({ ...f, district: e.target.value }))}
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Kabupaten / Kota</Label>
                  <Input
                    value={form.regency}
                    onChange={(e) => setForm((f) => ({ ...f, regency: e.target.value }))}
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Provinsi</Label>
                  <Input
                    value={form.province}
                    onChange={(e) => setForm((f) => ({ ...f, province: e.target.value }))}
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Kode Pos</Label>
                  <Input
                    value={form.postal_code}
                    onChange={(e) => setForm((f) => ({ ...f, postal_code: e.target.value }))}
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Telp / WA Sekolah</Label>
                  <Input
                    value={form.phone}
                    onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Email</Label>
                  <Input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Website</Label>
                  <Input
                    value={form.website}
                    onChange={(e) => setForm((f) => ({ ...f, website: e.target.value }))}
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Nama Kepala Sekolah</Label>
                  <Input
                    value={form.principal_name}
                    onChange={(e) => setForm((f) => ({ ...f, principal_name: e.target.value }))}
                    className="rounded-xl"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>NIP Kepala Sekolah (Opsional)</Label>
                  <Input
                    value={form.principal_nip}
                    onChange={(e) => setForm((f) => ({ ...f, principal_nip: e.target.value }))}
                    className="rounded-xl"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <Button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white"
                >
                  {saving ? (
                    <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4 mr-1.5" />
                  )}
                  Simpan Profil Sekolah
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
