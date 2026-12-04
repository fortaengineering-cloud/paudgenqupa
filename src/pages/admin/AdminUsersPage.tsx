import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link2, Loader2, Plus, Search, Shield, Trash2, UserPlus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { BilingualHeading } from "@/components/shared/BilingualHeading";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import type {
  AppRole,
  Guardian,
  GuardianRelation,
  Profile,
  Student,
  StudentGuardian,
  UserRoleRow,
} from "@/types/database";

export default function AdminUsersPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [guardianDialogOpen, setGuardianDialogOpen] = useState(false);
  const [linkDialogOpen, setLinkDialogOpen] = useState(false);

  const [guardianForm, setGuardianForm] = useState({
    full_name: "",
    relation: "mother" as GuardianRelation,
    phone: "",
    occupation: "",
    address: "",
    profile_id: "none",
  });

  const [linkForm, setLinkForm] = useState({
    guardian_id: "",
    student_id: "",
    is_primary: true,
  });

  const { data: accountsData, isLoading: loadingAccounts } = useQuery({
    queryKey: ["admin-users-roles"],
    queryFn: async () => {
      const [profilesRes, rolesRes] = await Promise.all([
        supabase.from("profiles").select("*").order("name", { ascending: true }),
        supabase.from("user_roles").select("*"),
      ]);
      if (profilesRes.error) {
        console.error("[AdminUsersPage] profiles error:", profilesRes.error);
      }
      if (rolesRes.error) {
        console.error("[AdminUsersPage] user_roles error:", rolesRes.error);
      }

      const rolesByUser = new Map<string, AppRole[]>();
      for (const r of (rolesRes.data ?? []) as UserRoleRow[]) {
        const list = rolesByUser.get(r.user_id) ?? [];
        list.push(r.role);
        rolesByUser.set(r.user_id, list);
      }

      return ((profilesRes.data ?? []) as Profile[]).map((p) => ({
        profile: p,
        roles: rolesByUser.get(p.user_id) ?? [],
      }));
    },
  });

  const { data: guardianData, isLoading: loadingGuardians } = useQuery({
    queryKey: ["admin-guardians-links"],
    queryFn: async () => {
      const [guardiansRes, studentsRes, linksRes] = await Promise.all([
        supabase.from("guardians").select("*").order("full_name", { ascending: true }),
        supabase
          .from("students")
          .select("*")
          .eq("status", "active")
          .order("full_name", { ascending: true }),
        supabase.from("student_guardians").select("*"),
      ]);

      if (guardiansRes.error) {
        console.error("[AdminUsersPage] guardians error:", guardiansRes.error);
      }
      if (studentsRes.error) {
        console.error("[AdminUsersPage] students error:", studentsRes.error);
      }
      if (linksRes.error) {
        console.error("[AdminUsersPage] student_guardians error:", linksRes.error);
      }

      const guardians = (guardiansRes.data ?? []) as Guardian[];
      const students = (studentsRes.data ?? []) as Student[];
      const guardianMap = new Map(guardians.map((g) => [g.id, g]));
      const studentMap = new Map(students.map((s) => [s.id, s]));

      const links: StudentGuardian[] = (linksRes.data ?? []).map((row) => ({
        ...row,
        student: studentMap.get(row.student_id),
        guardian: guardianMap.get(row.guardian_id),
      }));

      return {
        guardians,
        students,
        links,
      };
    },
  });

  const assignRoleMutation = useMutation({
    mutationFn: async ({ userId, role }: { userId: string; role: AppRole }) => {
      await supabase.from("user_roles").delete().eq("user_id", userId);
      const { error } = await supabase
        .from("user_roles")
        .insert({ user_id: userId, role });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-users-roles"] });
      toast({
        title: "Peran Diperbarui / Role Updated",
        description: "Hak akses akun berhasil diperbarui.",
      });
    },
    onError: (err: Error) => {
      toast({
        title: "Gagal mengubah peran / Role update failed",
        description: err.message,
        variant: "destructive",
      });
    },
  });

  const createGuardianMutation = useMutation({
    mutationFn: async () => {
      const selectedProfile =
        guardianForm.profile_id !== "none"
          ? accountsData?.find((a) => a.profile.id === guardianForm.profile_id)?.profile
          : null;

      const { error } = await supabase.from("guardians").insert({
        full_name: guardianForm.full_name.trim(),
        relation: guardianForm.relation,
        phone: guardianForm.phone.trim() || null,
        occupation: guardianForm.occupation.trim() || null,
        address: guardianForm.address.trim() || null,
        profile_id: selectedProfile?.id ?? null,
        user_id: selectedProfile?.user_id ?? null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-guardians-links"] });
      setGuardianDialogOpen(false);
      setGuardianForm({
        full_name: "",
        relation: "mother",
        phone: "",
        occupation: "",
        address: "",
        profile_id: "none",
      });
      toast({ title: "Wali Ditambahkan / Guardian Added" });
    },
    onError: (err: Error) => {
      toast({
        title: "Gagal menambahkan wali / Failed",
        description: err.message,
        variant: "destructive",
      });
    },
  });

  const linkStudentMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("student_guardians").insert({
        guardian_id: linkForm.guardian_id,
        student_id: linkForm.student_id,
        is_primary: linkForm.is_primary,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-guardians-links"] });
      setLinkDialogOpen(false);
      toast({ title: "Siswa & Wali Ditautkan / Linked" });
    },
    onError: (err: Error) => {
      toast({
        title: "Gagal menautkan / Link failed",
        description: err.message,
        variant: "destructive",
      });
    },
  });

  const unlinkMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("student_guardians").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-guardians-links"] });
      toast({ title: "Tautan Dihapus / Unlinked" });
    },
  });

  const filteredAccounts = (accountsData ?? []).filter((a) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      a.profile.name.toLowerCase().includes(q) ||
      a.profile.phone.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <BilingualHeading
        idText="Manajemen Pengguna & Wali Murid"
        enText="Users, Roles & Guardians"
        subtitleId="Atur peran akun (admin, guru, orang tua) dan tautkan wali ke siswa"
        subtitleEn="Assign user roles and link guardians to students"
      />

      <div className="relative max-w-md">
        <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari nama atau nomor HP... / Search name or phone..."
          className="pl-9 rounded-xl bg-white border-teal-900/15"
        />
      </div>

      <Tabs defaultValue="roles">
        <TabsList className="bg-[#EFEAE0] p-1 rounded-xl h-auto">
          <TabsTrigger value="roles" className="rounded-lg py-2 px-4 text-xs sm:text-sm font-semibold">
            <Shield className="h-4 w-4 mr-2" />
            Akun &amp; Peran / Account Roles
          </TabsTrigger>
          <TabsTrigger value="guardians" className="rounded-lg py-2 px-4 text-xs sm:text-sm font-semibold">
            <Link2 className="h-4 w-4 mr-2" />
            Wali &amp; Siswa / Guardians &amp; Students
          </TabsTrigger>
        </TabsList>

        <TabsContent value="roles" className="mt-4 space-y-3">
          {loadingAccounts ? (
            <Card className="montessori-card p-8 text-center text-sm text-slate-500">
              Memuat akun... / Loading accounts...
            </Card>
          ) : filteredAccounts.length === 0 ? (
            <Card className="montessori-card p-8 text-center text-sm text-slate-500">
              Tidak ada akun ditemukan / No accounts found.
            </Card>
          ) : (
            filteredAccounts
              .filter(({ roles }) => !roles.includes("admin_ppdb"))
              .map(({ profile, roles }) => {
              const currentRole = roles[0] ?? "parent";
              return (
                <Card key={profile.id} className="montessori-card">
                  <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <p className="font-semibold text-slate-900">{profile.name}</p>
                      <p className="text-xs text-slate-500">
                        HP/WA: {profile.phone || "—"} • ID: {profile.user_id.slice(0, 8)}...
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <Badge
                        variant="outline"
                        className="capitalize border-teal-200 bg-teal-50 text-teal-800"
                      >
                        {currentRole}
                      </Badge>
                      <Select
                        value={currentRole === "admin" ? "admin_tk" : currentRole}
                        onValueChange={(v) =>
                          assignRoleMutation.mutate({
                            userId: profile.user_id,
                            role: v as AppRole,
                          })
                        }
                      >
                        <SelectTrigger className="w-44 rounded-xl bg-white">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="admin_tk">Admin TK (admin_tk)</SelectItem>
                          <SelectItem value="teacher">Guru / Teacher</SelectItem>
                          <SelectItem value="parent">Orang Tua / Parent</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </CardContent>
                </Card>
              );
            })
          )}
        </TabsContent>

        <TabsContent value="guardians" className="mt-4 space-y-4">
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() => setGuardianDialogOpen(true)}
              variant="outline"
              className="rounded-xl border-teal-200 bg-white text-teal-800"
            >
              <UserPlus className="h-4 w-4 mr-2" />
              Tambah Data Wali / Add Guardian
            </Button>
            <Button
              onClick={() => setLinkDialogOpen(true)}
              className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white"
            >
              <Plus className="h-4 w-4 mr-2" />
              Tautkan Wali ke Siswa / Link Guardian to Student
            </Button>
          </div>

          <Card className="montessori-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">
                Daftar Tautan Wali &amp; Siswa / Student-Guardian Links
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {loadingGuardians ? (
                <p className="text-sm text-slate-500 py-4">Memuat data... / Loading...</p>
              ) : (guardianData?.links ?? []).length === 0 ? (
                <p className="text-sm text-slate-500 py-4">
                  Belum ada tautan wali &amp; siswa / No student-guardian links yet.
                </p>
              ) : (
                (guardianData?.links ?? []).map((link) => (
                  <div
                    key={link.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-100 bg-[#FAF8F3]"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {link.student?.full_name || "Siswa"}{" "}
                        <span className="text-xs font-normal text-slate-500">
                          ({link.student?.nis})
                        </span>
                      </p>
                      <p className="text-xs text-teal-700 truncate">
                        Wali: {link.guardian?.full_name} ({link.guardian?.relation}) •{" "}
                        {link.guardian?.phone || "No Phone"}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => unlinkMutation.mutate(link.id)}
                      className="text-red-600 hover:bg-red-50 rounded-xl shrink-0"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Add Guardian Dialog */}
      <Dialog open={guardianDialogOpen} onOpenChange={setGuardianDialogOpen}>
        <DialogContent className="rounded-2xl max-w-md">
          <DialogHeader>
            <DialogTitle>Tambah Wali Murid / Add Guardian</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createGuardianMutation.mutate();
            }}
            className="space-y-3"
          >
            <div className="space-y-1.5">
              <Label>Nama Lengkap Wali / Full Name *</Label>
              <Input
                value={guardianForm.full_name}
                onChange={(e) =>
                  setGuardianForm((f) => ({ ...f, full_name: e.target.value }))
                }
                required
                className="rounded-xl"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Hubungan / Relation</Label>
                <Select
                  value={guardianForm.relation}
                  onValueChange={(v) =>
                    setGuardianForm((f) => ({ ...f, relation: v as GuardianRelation }))
                  }
                >
                  <SelectTrigger className="rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="mother">Ibu / Mother</SelectItem>
                    <SelectItem value="father">Ayah / Father</SelectItem>
                    <SelectItem value="other">Wali / Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Nomor HP / Phone</Label>
                <Input
                  value={guardianForm.phone}
                  onChange={(e) =>
                    setGuardianForm((f) => ({ ...f, phone: e.target.value }))
                  }
                  placeholder="0812..."
                  className="rounded-xl"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Tautkan ke Akun Login / Link Auth Profile</Label>
              <Select
                value={guardianForm.profile_id}
                onValueChange={(v) =>
                  setGuardianForm((f) => ({ ...f, profile_id: v }))
                }
              >
                <SelectTrigger className="rounded-xl">
                  <SelectValue placeholder="Pilih akun orang tua" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">— Belum ditautkan / None —</SelectItem>
                  {(accountsData ?? []).map((a) => (
                    <SelectItem key={a.profile.id} value={a.profile.id}>
                      {a.profile.name} ({a.profile.phone})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button
                type="submit"
                disabled={createGuardianMutation.isPending}
                className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white"
              >
                {createGuardianMutation.isPending && (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                )}
                Simpan / Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Link Guardian to Student Dialog */}
      <Dialog open={linkDialogOpen} onOpenChange={setLinkDialogOpen}>
        <DialogContent className="rounded-2xl max-w-md">
          <DialogHeader>
            <DialogTitle>Tautkan Wali ke Siswa / Link Guardian &amp; Student</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              linkStudentMutation.mutate();
            }}
            className="space-y-3"
          >
            <div className="space-y-1.5">
              <Label>Pilih Siswa / Select Student</Label>
              <Select
                value={linkForm.student_id}
                onValueChange={(v) => setLinkForm((f) => ({ ...f, student_id: v }))}
              >
                <SelectTrigger className="rounded-xl">
                  <SelectValue placeholder="Pilih siswa..." />
                </SelectTrigger>
                <SelectContent>
                  {(guardianData?.students ?? []).map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.full_name} ({s.nis})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Pilih Wali / Select Guardian</Label>
              <Select
                value={linkForm.guardian_id}
                onValueChange={(v) => setLinkForm((f) => ({ ...f, guardian_id: v }))}
              >
                <SelectTrigger className="rounded-xl">
                  <SelectValue placeholder="Pilih wali..." />
                </SelectTrigger>
                <SelectContent>
                  {(guardianData?.guardians ?? []).map((g) => (
                    <SelectItem key={g.id} value={g.id}>
                      {g.full_name} ({g.relation})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <DialogFooter>
              <Button
                type="submit"
                disabled={
                  linkStudentMutation.isPending ||
                  !linkForm.student_id ||
                  !linkForm.guardian_id
                }
                className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white"
              >
                {linkStudentMutation.isPending && (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                )}
                Tautkan / Link
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
