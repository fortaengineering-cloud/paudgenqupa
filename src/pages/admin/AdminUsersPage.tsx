import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  KeyRound,
  Link2,
  Loader2,
  Plus,
  Search,
  Shield,
  Trash2,
  UserPlus,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { resetParentPasswordToDefault } from "@/lib/auth";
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
  const [search, setSearch] = useState("");
  const [guardianDialogOpen, setGuardianDialogOpen] = useState(false);
  const [linkDialogOpen, setLinkDialogOpen] = useState(false);

  const [accountsData, setAccountsData] = useState<
    Array<{ profile: Profile; roles: AppRole[] }>
  >([]);
  const [loadingAccounts, setLoadingAccounts] = useState(true);

  const [guardians, setGuardians] = useState<Guardian[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [links, setLinks] = useState<StudentGuardian[]>([]);
  const [loadingGuardians, setLoadingGuardians] = useState(true);

  const [fetchError, setFetchError] = useState<{ message: string; code?: string } | null>(
    null
  );
  const [submittingGuardian, setSubmittingGuardian] = useState(false);
  const [submittingLink, setSubmittingLink] = useState(false);
  const [resettingUserId, setResettingUserId] = useState<string | null>(null);
  const [deletingUserId, setDeletingUserId] = useState<string | null>(null);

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

  const loadAccounts = useCallback(async () => {
    setLoadingAccounts(true);
    try {
      const [profilesRes, rolesRes] = await Promise.all([
        supabase.from("profiles").select("*").order("name", { ascending: true }),
        supabase.from("user_roles").select("*"),
      ]);

      const err = profilesRes.error || rolesRes.error;
      if (err) {
        console.error("[AdminUsersPage] Accounts error:", err);
        setFetchError({ message: err.message, code: err.code });
      }

      const rolesByUser = new Map<string, AppRole[]>();
      for (const r of (rolesRes.data ?? []) as UserRoleRow[]) {
        const list = rolesByUser.get(r.user_id) ?? [];
        list.push(r.role);
        rolesByUser.set(r.user_id, list);
      }

      setAccountsData(
        ((profilesRes.data ?? []) as Profile[]).map((p) => ({
          profile: p,
          roles: rolesByUser.get(p.user_id) ?? [],
        }))
      );
    } catch (err: unknown) {
      console.error("[AdminUsersPage] Unexpected accounts error:", err);
      setFetchError({
        message: err instanceof Error ? err.message : "Gagal memuat akun.",
      });
    } finally {
      setLoadingAccounts(false);
    }
  }, []);

  const loadGuardiansAndStudents = useCallback(async () => {
    setLoadingGuardians(true);
    try {
      const [guardiansRes, studentsRes, linksRes] = await Promise.all([
        supabase.from("guardians").select("*").order("full_name", { ascending: true }),
        supabase.from("students").select("*").order("nis"),
        supabase.from("student_guardians").select("*"),
      ]);

      const err = guardiansRes.error || studentsRes.error || linksRes.error;
      if (err) {
        console.error("[AdminUsersPage] Guardians/Students error:", err);
        setFetchError({ message: err.message, code: err.code });
      }

      const guardianRows = (guardiansRes.data ?? []) as Guardian[];
      const studentRows = (studentsRes.data ?? []) as Student[];
      const guardianMap = new Map(guardianRows.map((g) => [g.id, g]));
      const studentMap = new Map(studentRows.map((s) => [s.id, s]));

      const mergedLinks: StudentGuardian[] = (linksRes.data ?? []).map((row) => ({
        ...row,
        student: studentMap.get(row.student_id),
        guardian: guardianMap.get(row.guardian_id),
      }));

      setGuardians(guardianRows);
      setStudents(studentRows);
      setLinks(mergedLinks);
    } catch (err: unknown) {
      console.error("[AdminUsersPage] Unexpected guardians error:", err);
      setFetchError({
        message: err instanceof Error ? err.message : "Gagal memuat wali & siswa.",
      });
    } finally {
      setLoadingGuardians(false);
    }
  }, []);

  useEffect(() => {
    loadAccounts();
    loadGuardiansAndStudents();
  }, [loadAccounts, loadGuardiansAndStudents]);

  const handleAssignRole = async (userId: string, role: AppRole) => {
    try {
      await supabase.from("user_roles").delete().eq("user_id", userId);
      const { error } = await supabase
        .from("user_roles")
        .insert({ user_id: userId, role });
      if (error) throw error;
      toast({
        title: "Peran Diperbarui / Role Updated",
        description: "Hak akses akun berhasil diperbarui.",
      });
      await loadAccounts();
    } catch (err: unknown) {
      console.error("[AdminUsersPage] Assign role error:", err);
      toast({
        title: "Gagal mengubah peran / Role update failed",
        description: err instanceof Error ? err.message : "Error",
        variant: "destructive",
      });
    }
  };

  const handleResetPassword = async (userId: string, name: string) => {
    if (
      !window.confirm(
        `Reset password akun orang tua "${name}" menjadi default "123456"?`
      )
    ) {
      return;
    }
    setResettingUserId(userId);
    try {
      await resetParentPasswordToDefault(userId);
      toast({
        title: "Password Direset / Password Reset",
        description: `Password ${name} berhasil direset ke default: 123456`,
      });
    } catch (err: unknown) {
      console.error("[AdminUsersPage] Reset password error:", err);
      toast({
        title: "Gagal reset password / Reset failed",
        description: err instanceof Error ? err.message : "Error",
        variant: "destructive",
      });
    } finally {
      setResettingUserId(null);
    }
  };

  const handleDeleteParentAndChildren = async (
    profile: Profile,
    linkedStudents: Student[]
  ) => {
    const childNames =
      linkedStudents.length > 0
        ? linkedStudents.map((s) => s.full_name).join(", ")
        : "tidak ada siswa tertaut";

    if (
      !window.confirm(
        `PERHATIAN: Menghapus akun orang tua "${profile.name}" akan MENGHAPUS PERMANEN akun ini beserta seluruh data anak/murid (${childNames}). Tindakan ini tidak dapat dibatalkan. Lanjutkan?`
      )
    ) {
      return;
    }

    setDeletingUserId(profile.user_id);
    try {
      // 1. Delete all linked students (cascades to enrollments, reports, checklists, portfolios, etc.)
      if (linkedStudents.length > 0) {
        const studentIds = linkedStudents.map((s) => s.id);
        const { error: stuErr } = await supabase
          .from("students")
          .delete()
          .in("id", studentIds);
        if (stuErr) throw stuErr;
      }

      // 2. Delete guardian records for this parent
      const matchingGuardians = guardians.filter(
        (g) => g.user_id === profile.user_id || g.profile_id === profile.id
      );
      if (matchingGuardians.length > 0) {
        const gIds = matchingGuardians.map((g) => g.id);
        await supabase.from("guardians").delete().in("id", gIds);
      }

      // 3. Delete PPDB children records for this profile
      await supabase.from("children").delete().eq("parent_id", profile.id);

      // 4. Delete user_roles and profile
      await supabase.from("user_roles").delete().eq("user_id", profile.user_id);
      const { error: profErr } = await supabase
        .from("profiles")
        .delete()
        .eq("id", profile.id);
      if (profErr) throw profErr;

      toast({
        title: "Akun & Data Anak Dihapus / Deleted",
        description: `Akun ${profile.name} dan seluruh data murid terkait telah dihapus.`,
      });
      await Promise.all([loadAccounts(), loadGuardiansAndStudents()]);
    } catch (err: unknown) {
      console.error("[AdminUsersPage] Delete parent error:", err);
      toast({
        title: "Gagal menghapus / Delete failed",
        description: err instanceof Error ? err.message : "Terjadi kesalahan.",
        variant: "destructive",
      });
    } finally {
      setDeletingUserId(null);
    }
  };

  const handleCreateGuardian = async () => {
    setSubmittingGuardian(true);
    try {
      const selectedProfile =
        guardianForm.profile_id !== "none"
          ? accountsData.find((a) => a.profile.id === guardianForm.profile_id)?.profile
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
      await loadGuardiansAndStudents();
    } catch (err: unknown) {
      console.error("[AdminUsersPage] Create guardian error:", err);
      toast({
        title: "Gagal menambahkan wali / Failed",
        description: err instanceof Error ? err.message : "Error",
        variant: "destructive",
      });
    } finally {
      setSubmittingGuardian(false);
    }
  };

  const handleLinkStudent = async () => {
    setSubmittingLink(true);
    try {
      const { error } = await supabase.from("student_guardians").insert({
        guardian_id: linkForm.guardian_id,
        student_id: linkForm.student_id,
        is_primary: linkForm.is_primary,
      });
      if (error) throw error;

      setLinkDialogOpen(false);
      toast({ title: "Siswa & Wali Ditautkan / Linked" });
      await loadGuardiansAndStudents();
    } catch (err: unknown) {
      console.error("[AdminUsersPage] Link student error:", err);
      toast({
        title: "Gagal menautkan / Link failed",
        description: err instanceof Error ? err.message : "Error",
        variant: "destructive",
      });
    } finally {
      setSubmittingLink(false);
    }
  };

  const handleUnlink = async (id: string) => {
    try {
      const { error } = await supabase.from("student_guardians").delete().eq("id", id);
      if (error) throw error;
      toast({ title: "Tautan Dihapus / Unlinked" });
      await loadGuardiansAndStudents();
    } catch (err: unknown) {
      console.error("[AdminUsersPage] Unlink error:", err);
      toast({
        title: "Gagal menghapus tautan",
        description: err instanceof Error ? err.message : "Error",
        variant: "destructive",
      });
    }
  };

  const getLinkedStudentsForProfile = (profile: Profile): Student[] => {
    const guardianIds = new Set(
      guardians
        .filter((g) => g.user_id === profile.user_id || g.profile_id === profile.id)
        .map((g) => g.id)
    );
    if (guardianIds.size === 0) return [];
    const seen = new Set<string>();
    const result: Student[] = [];
    for (const l of links) {
      if (guardianIds.has(l.guardian_id) && l.student && !seen.has(l.student.id)) {
        seen.add(l.student.id);
        result.push(l.student);
      }
    }
    return result;
  };

  const filteredAccounts = accountsData.filter((a) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    const childNames = getLinkedStudentsForProfile(a.profile)
      .map((s) => s.full_name.toLowerCase())
      .join(" ");
    return (
      a.profile.name.toLowerCase().includes(q) ||
      a.profile.phone.toLowerCase().includes(q) ||
      childNames.includes(q)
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

      {fetchError && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 flex items-start gap-3 text-sm">
          <AlertCircle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">
              Gagal memuat data {fetchError.code ? `(Kode: ${fetchError.code})` : ""}
            </p>
            <p className="text-xs mt-0.5">{fetchError.message}</p>
          </div>
        </div>
      )}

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
                const linkedStudents =
                  currentRole === "parent" ? getLinkedStudentsForProfile(profile) : [];
                const childNamesText =
                  linkedStudents.length > 0
                    ? linkedStudents.map((s) => s.full_name).join(", ")
                    : null;

                return (
                  <Card key={profile.id} className="montessori-card">
                    <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <p className="font-semibold text-slate-900">{profile.name}</p>
                        <p className="text-xs text-slate-500">
                          HP/WA: {profile.phone || "—"}
                          {currentRole === "parent" && (
                            <>
                              {" "}
                              • Anak:{" "}
                              <span className="font-medium text-teal-700">
                                {childNamesText || "Belum tertaut"}
                              </span>
                            </>
                          )}{" "}
                          • ID: {profile.user_id.slice(0, 8)}...
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant="outline"
                          className="capitalize border-teal-200 bg-teal-50 text-teal-800"
                        >
                          {currentRole}
                        </Badge>
                        {currentRole === "parent" && (
                          <>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={resettingUserId === profile.user_id}
                              onClick={() =>
                                handleResetPassword(profile.user_id, profile.name)
                              }
                              className="rounded-xl border-amber-200 bg-amber-50/70 text-amber-900 hover:bg-amber-100 text-xs"
                            >
                              {resettingUserId === profile.user_id ? (
                                <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                              ) : (
                                <KeyRound className="h-3.5 w-3.5 mr-1.5" />
                              )}
                              Reset Password
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={deletingUserId === profile.user_id}
                              onClick={() =>
                                handleDeleteParentAndChildren(profile, linkedStudents)
                              }
                              className="rounded-xl border-red-200 bg-red-50/70 text-red-700 hover:bg-red-100 text-xs"
                              title="Hapus akun orang tua beserta seluruh data anak/murid"
                            >
                              {deletingUserId === profile.user_id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="h-3.5 w-3.5" />
                              )}
                            </Button>
                          </>
                        )}
                        <Select
                          value={currentRole === "admin" ? "admin_tk" : currentRole}
                          onValueChange={(v) =>
                            handleAssignRole(profile.user_id, v as AppRole)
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
              ) : links.length === 0 ? (
                <p className="text-sm text-slate-500 py-4">
                  Belum ada tautan wali &amp; siswa / No student-guardian links yet.
                </p>
              ) : (
                links.map((link) => (
                  <div
                    key={link.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-100 bg-[#FAF8F3]"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {link.student?.full_name || "Siswa"}{" "}
                        <span className="text-xs font-normal text-slate-500">
                          ({link.student?.nis || "—"})
                        </span>
                      </p>
                      <p className="text-xs text-teal-700 truncate">
                        Wali: {link.guardian?.full_name || "—"} ({link.guardian?.relation || "—"}) •{" "}
                        {link.guardian?.phone || "No Phone"}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleUnlink(link.id)}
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
              handleCreateGuardian();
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
                  {accountsData.map((a) => (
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
                disabled={submittingGuardian}
                className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white"
              >
                {submittingGuardian && (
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
              handleLinkStudent();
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
                  {students.map((s) => (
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
                  {guardians.map((g) => (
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
                  submittingLink ||
                  !linkForm.student_id ||
                  !linkForm.guardian_id
                }
                className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white"
              >
                {submittingLink && (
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
