import { useEffect, useState, useRef } from "react";
import { useReactToPrint } from "react-to-print";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { Search, CheckCircle, XCircle, Clock, Users, Download, MessageSquare, Trash2, Edit, ExternalLink, FileText, Wallet, UploadCloud, Printer, GraduationCap, KeyRound } from "lucide-react";
import { resetParentPasswordToDefault } from "@/lib/auth";
import { logActivity } from "@/lib/logger";
import StudentProfilePrint from "./StudentProfilePrint";

interface Applicant {
  id: string;
  full_name: string;
  birth_place: string;
  birth_date: string;
  gender: string;
  child_order: number;
  address: string | null;
  status: "pending" | "verified" | "rejected";
  created_at: string;
  profiles: {
    user_id?: string;
    name: string;
    phone: string;
    address: string | null;
  } | null;
  payments?: any[]; 
  metadata?: any;
}

const statusConfig = {
  pending: { label: "Menunggu", variant: "secondary" as const, icon: Clock },
  verified: { label: "Terverifikasi", variant: "default" as const, icon: CheckCircle },
  rejected: { label: "Ditolak", variant: "destructive" as const, icon: XCircle },
};

const DEFAULT_SETTINGS = {
  bank_info: "BSI - 7148785443 a.n Ayi Jabaruti",
  wa_template_tagihan: "Assalamu'alaikum Ayah/Bunda [NAMA_AYAH] / [NAMA_IBU], ✨\n\nAlhamdulillah, pendaftaran online ananda [NAMA_ANAK] telah berhasil masuk ke sistem PPDB PAUD Tunas GenQuPa. 🏫\n\nUntuk melanjutkan proses pendaftaran ke tahap berikutnya, mohon berkenan menyelesaikan biaya pendaftaran sebesar Rp 200.000,-. Pembayaran dapat dilakukan secara tunai (cash) atau melalui transfer ke rekening berikut:\n\n💳 [BANK_INFO]\n\nBagi Ayah/Bunda yang melakukan pembayaran via transfer, mohon untuk segera mengonfirmasi dengan mengunggah bukti transfer di aplikasi, atau membalas pesan WA ini agar data dapat segera kami verifikasi. 🧾✅\n\nPengumuman selanjutnya terkait alur PPDB akan kami infokan melalui pesan WA dan juga dapat dipantau langsung di aplikasi. 📱\n\nTerima kasih atas kepercayaannya memilih PAUD Tunas GenQuPa. Semoga Allah Ta'ala meridhai dan senantiasa memberikan kemudahan bagi kita semua. 🤲\n\nJazaakumullaahu khayran wa baarakallahu fiikum.\nPanitia PPDB PAUD Tunas GenQuPa 🌿",
  wa_template_penerimaan: "Assalamu'alaikum [NAMA_ORTU], ✨\n\nAlhamdulillah, ananda [NAMA_ANAK] dinyatakan *LULUS* dalam seleksi penerimaan siswa baru TK/PAUD Tunas GenQuPa. 🏫🎊\n\nUntuk melanjutkan proses aktivasi siswa, mohon berkenan menyelesaikan pembayaran *Uang Masuk* (mencakup uang sarana sekolah, seragam, buku, dan perlengkapan belajar) sebesar:\n💰 *Total Nominal:* [NOMINAL_UANG_MASUK]\n📅 *Batas Waktu:* paling lambat tanggal [BATAS_WAKTU]\n\nPembayaran dapat dilakukan melalui transfer ke rekening:\n💳 [BANK_INFO]\n\nMohon konfirmasi dengan membalas pesan WA ini setelah melakukan pembayaran. Jazaakumullaahu khayran. 🤲\nPanitia PPDB TK/PAUD Tunas GenQuPa 🌿",
};

// --- FUNGSI MENGHITUNG USIA ---
const getAgeStr = (dateString: string | null) => {
  if (!dateString) return "";
  const birthDate = new Date(dateString);
  const today = new Date();
  const ageInYears = (today.getTime() - birthDate.getTime()) / (1000 * 60 * 60 * 24 * 365.25);
  return `${Math.max(0, ageInYears).toFixed(1).replace('.', ',')} Tahun`;
};

export default function ApplicantList() {
  const [applicants, setApplicants] = useState<Applicant[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string>("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [editData, setEditData] = useState<any>({});

  const [isPayModalOpen, setIsPayModalOpen] = useState(false);
  const [isSubmittingPay, setIsSubmittingPay] = useState(false);
  const [payData, setPayData] = useState({ childId: "", childName: "", amount: "200000", note: "Konfirmasi via WhatsApp" });
  const [payFile, setPayFile] = useState<File | null>(null);

  const [printData, setPrintData] = useState<any>(null);
  const componentRef = useRef<HTMLDivElement>(null);
  const handlePrint = useReactToPrint({
    contentRef: componentRef,
    documentTitle: `Profil_Murid_${printData?.full_name || 'GenQuPa'}`,
  });

  const triggerPrint = (data: any) => {
    setPrintData(data);
    setTimeout(() => {
      handlePrint();
    }, 500);
  };

  useEffect(() => {
    fetchApplicants();
  }, []);

  const formatPhoneForWA = (phone: string) => {
    if (!phone) return "";
    let cleaned = phone.replace(/\D/g, "");
    if (cleaned.startsWith("0")) return "62" + cleaned.slice(1);
    if (!cleaned.startsWith("62")) return "62" + cleaned;
    return cleaned;
  };

  const sendWAMessage = async (applicant: any, type: "tagihan" | "penerimaan") => {
    const { data: dbSettings } = await supabase.from('app_settings' as any).select('*').maybeSingle();
    const settings = (dbSettings as any) || DEFAULT_SETTINGS;
    
    let rawPhone = applicant.profiles?.phone || applicant.metadata?.telpAyah || applicant.metadata?.telpIbu || "";
    if (!rawPhone) {
      toast({ title: "Gagal", description: "Nomor WhatsApp tidak ditemukan.", variant: "destructive" });
      return;
    }

    const formattedPhone = formatPhoneForWA(rawPhone);
    const template = type === "tagihan" ? settings.wa_template_tagihan : settings.wa_template_penerimaan;
    
    const ayah = applicant.metadata?.namaAyah || "";
    const ibu = applicant.metadata?.namaIbu || "";
    let parentNameCombined = "";
    
    if (ayah && ibu) {
      parentNameCombined = `Ayah/Bunda ${ayah} / ${ibu}`;
    } else if (ayah || ibu) {
      parentNameCombined = `Ayah/Bunda ${ayah || ibu}`;
    } else {
      parentNameCombined = `Ayah/Bunda ${applicant.profiles?.name || "Orang Tua"}`;
    }
    
    let nominalUangMasuk = "Rp 2.500.000";
    let batasWaktu = "15 Juli 2026";
    if (type === "penerimaan") {
      const inputNominal = window.prompt(
        "Masukkan Nominal Total Uang Masuk (contoh: Rp 2.500.000):",
        nominalUangMasuk
      );
      if (inputNominal === null) return;
      nominalUangMasuk = inputNominal.trim() || nominalUangMasuk;

      const inputBatas = window.prompt(
        "Masukkan Batas Waktu Pembayaran (paling lambat tanggal ...):",
        batasWaktu
      );
      if (inputBatas === null) return;
      batasWaktu = inputBatas.trim() || batasWaktu;
    }

    const message = template
      .replace(/\[NAMA_ORTU\]/g, parentNameCombined)
      .replace(/\[NAMA_AYAH\]/g, ayah || "Ayah")
      .replace(/\[NAMA_IBU\]/g, ibu || "Bunda")
      .replace(/\[NOMINAL_UANG_MASUK\]/g, nominalUangMasuk)
      .replace(/\[BATAS_WAKTU\]/g, batasWaktu)
      .replace(/\[NAMA_ANAK\]/g, applicant.full_name)
      .replace(/\[BANK_INFO\]/g, settings.bank_info);

    const encodedMessage = encodeURIComponent(message);
    const whatsappUrl = `https://api.whatsapp.com/send?phone=${formattedPhone}&text=${encodedMessage}`;
    
    window.open(whatsappUrl, "_blank");
    logActivity(`Kirim WhatsApp`, `Mengirim pesan ${type} ke ${parentNameCombined}`);

    try {
      const currentMetadata = applicant.metadata || {};
      const updatedMetadata = {
        ...currentMetadata,
        ...(type === "tagihan" ? { wa_tagihan_sent: true } : { wa_lulus_sent: true })
      };

      const { error } = await supabase
        .from('children' as any)
        .update({ metadata: updatedMetadata })
        .eq('id', applicant.id);

      if (error) throw error;
      
      fetchApplicants();
    } catch (err) {
      console.error("Gagal update status pengiriman WA:", err);
    }
  };

  const fetchApplicants = async () => {
    const { data, error } = await supabase
      .from("children" as any)
      .select("*, profiles!children_parent_id_fkey(user_id, name, phone, address), payments(id, status, amount)")
      .order("created_at", { ascending: false });

    if (data) setApplicants(data as unknown as Applicant[]);
    setLoading(false);
  };

  const updateStatus = async (id: string, status: "verified" | "rejected") => {
    const { error } = await supabase
      .from("children" as any)
      .update({ status })
      .eq("id", id);

    if (error) {
      toast({ title: "Gagal", description: error.message, variant: "destructive" });
    } else {
      const applicant = applicants.find(a => a.id === id);
      logActivity(`Verifikasi Pendaftar`, `Mengubah status ${applicant?.full_name} menjadi ${statusConfig[status].label}`);
      fetchApplicants();
      toast({ title: "Berhasil!", description: `Status diubah menjadi ${statusConfig[status].label}.` });
    }
  };

  const handleResetParentPassword = async (applicant: Applicant) => {
    const targetUserId = applicant.profiles?.user_id;
    if (!targetUserId) {
      toast({
        title: "Tidak dapat mereset",
        description: "ID akun orang tua tidak ditemukan.",
        variant: "destructive",
      });
      return;
    }

    const parentName = applicant.profiles?.name || applicant.full_name;
    if (
      !window.confirm(
        `Reset password akun orang tua "${parentName}" menjadi default "123456"?`
      )
    ) {
      return;
    }

    try {
      await resetParentPasswordToDefault(targetUserId);
      logActivity("Reset Password Ortu", `Reset password akun ${parentName} ke default 123456`);
      toast({
        title: "Password Direset!",
        description: `Password akun ${parentName} sekarang: 123456`,
      });
    } catch (err: unknown) {
      toast({
        title: "Gagal Reset Password",
        description: err instanceof Error ? err.message : "Terjadi kesalahan.",
        variant: "destructive",
      });
    }
  };

  const handleDelete = async (applicant: Applicant) => {
    if (!window.confirm(`Yakin ingin MENGHAPUS PERMANEN data Ananda ${applicant.full_name} beserta seluruh dokumen yang diupload? Tindakan ini tidak dapat dibatalkan.`)) return;
    toast({ title: "Menghapus data...", description: "Sedang membersihkan file dari server." });

    try {
      const filesToDelete: string[] = [];
      if (applicant.metadata) {
        ['foto', 'kk', 'akte', 'ktp_ayah', 'ktp_ibu'].forEach(key => {
          const fileUrl = applicant.metadata[key];
          if (fileUrl && typeof fileUrl === 'string' && fileUrl.includes('/dokumen-ppdb/')) {
            const path = fileUrl.split('/dokumen-ppdb/')[1];
            if (path) filesToDelete.push(path);
          }
        });
      }

      if (filesToDelete.length > 0) {
        await supabase.storage.from('dokumen-ppdb').remove(filesToDelete);
      }

      await supabase.from('payments' as any).delete().eq('child_id', applicant.id);
      const { error: dbError } = await supabase.from('children' as any).delete().eq('id', applicant.id);
      if (dbError) throw dbError;

      toast({ title: "Sapu Bersih Berhasil!", description: `Data ${applicant.full_name} dihapus.` });
      fetchApplicants();
    } catch (error: any) {
      toast({ title: "Gagal Menghapus", description: error.message, variant: "destructive" });
    }
  };

  const handleOpenPayModal = (app: Applicant) => {
    setPayData({ childId: app.id, childName: app.full_name, amount: "200000", note: "Konfirmasi via WhatsApp" });
    setPayFile(null);
    setIsPayModalOpen(true);
  };

  const handleSavePayment = async () => {
    if (!payData.amount) return;
    setIsSubmittingPay(true);
    
    try {
      let uploadedUrl = "-"; 
      
      if (payFile) {
        const fileExt = payFile.name.split('.').pop();
        const fileName = `receipts_wa/${payData.childId}_${Date.now()}.${fileExt}`;
        
        const { error: uploadError } = await supabase.storage
          .from('dokumen-ppdb')
          .upload(fileName, payFile, { upsert: true });

        if (uploadError) throw new Error(`Gagal upload bukti: ${uploadError.message}`);

        const { data } = supabase.storage.from('dokumen-ppdb').getPublicUrl(fileName);
        uploadedUrl = data.publicUrl;
      }

      const payload: any = {
        child_id: payData.childId,
        amount: parseInt(payData.amount),
        status: 'verified',
        notes: payData.note,
        category: 'Pendaftaran', 
        proof_url: uploadedUrl 
      };

      const { error } = await supabase.from('payments' as any).insert([payload]);
      if (error) throw error;
      
      toast({ title: "Pembayaran Dicatat!", description: `Data pembayaran ${payData.childName} berhasil disimpan.` });
      setIsPayModalOpen(false);
      logActivity('Input Bayar WA', `Input manual bayar ${payData.childName} nominal ${payData.amount}`);
      
      fetchApplicants();
    } catch (error: any) {
      toast({ title: "Gagal", description: error.message, variant: "destructive" });
    } finally {
      setIsSubmittingPay(false);
    }
  };

  const handleEditClick = (applicant: Applicant) => {
    setEditingId(applicant.id);
    const m = applicant.metadata || {};
    
    let safeGender = applicant.gender || "";
    if (safeGender.toLowerCase() === "laki-laki" || safeGender.toLowerCase() === "l") safeGender = "male";
    if (safeGender.toLowerCase() === "perempuan" || safeGender.toLowerCase() === "p") safeGender = "female";

    setEditData({
      full_name: applicant.full_name || "",
      gender: safeGender,
      birth_place: applicant.birth_place || "",
      birth_date: applicant.birth_date || "",
      address: applicant.address || "",
      
      namaPanggilan: m.namaPanggilan || "",
      nikAnak: m.nikAnak || "",
      kelasTujuan: m.kelasTujuan || "",
      statusAnak: m.statusAnak || "",
      anakKe: m.anakKe || "",
      jumlahSaudara: m.jumlahSaudara || "",
      tinggalBersama: m.tinggalBersama || "",
      jarakSekolah: m.jarakSekolah || "",
      asalSekolah: m.asalSekolah || "",
      kelasAsal: m.kelasAsal || "",
      riwayatTilawah: m.riwayatTilawah || "",
      jumlahHafalan: m.jumlahHafalan || "",

      namaAyah: m.namaAyah || "",
      nikAyah: m.nikAyah || "",
      telpAyah: m.telpAyah || "",
      pekerjaanAyah: m.pekerjaanAyah || "",
      alamatKerjaAyah: m.alamatKerjaAyah || "",
      
      namaIbu: m.namaIbu || "",
      nikIbu: m.nikIbu || "",
      telpIbu: m.telpIbu || "",
      pekerjaanIbu: m.pekerjaanIbu || "",
      alamatKerjaIbu: m.alamatKerjaIbu || "",
      akunIg: m.akunIg || "",

      foto: m.foto || "",
      kk: m.kk || "",
      akte: m.akte || "",
      ktp_ayah: m.ktp_ayah || "",
      ktp_ibu: m.ktp_ibu || "",
      
      originalMetadata: m
    });
    setIsEditModalOpen(true);
  };

  const handleSaveEdit = async () => {
    if (!editData.gender || !['male', 'female'].includes(editData.gender)) {
      toast({ title: "Perhatian", description: "Pilih Jenis Kelamin terlebih dahulu.", variant: "destructive" });
      return;
    }

    setSavingEdit(true);
    try {
      const updatedMetadata = {
        ...editData.originalMetadata,
        namaPanggilan: editData.namaPanggilan,
        nikAnak: editData.nikAnak,
        kelasTujuan: editData.kelasTujuan,
        statusAnak: editData.statusAnak,
        anakKe: editData.anakKe,
        jumlahSaudara: editData.jumlahSaudara,
        tinggalBersama: editData.tinggalBersama,
        jarakSekolah: editData.jarakSekolah,
        asalSekolah: editData.asalSekolah,
        kelasAsal: editData.kelasAsal,
        riwayatTilawah: editData.riwayatTilawah,
        jumlahHafalan: editData.jumlahHafalan,
        namaAyah: editData.namaAyah,
        nikAyah: editData.nikAyah,
        telpAyah: editData.telpAyah,
        pekerjaanAyah: editData.pekerjaanAyah,
        alamatKerjaAyah: editData.alamatKerjaAyah,
        namaIbu: editData.namaIbu,
        nikIbu: editData.nikIbu,
        telpIbu: editData.telpIbu,
        pekerjaanIbu: editData.pekerjaanIbu,
        alamatKerjaIbu: editData.alamatKerjaIbu,
        akunIg: editData.akunIg,
      };

      const payload = {
        full_name: editData.full_name,
        gender: editData.gender,
        birth_place: editData.birth_place,
        birth_date: editData.birth_date || null,
        address: editData.address,
        metadata: updatedMetadata
      };

      const { error } = await supabase.from('children' as any).update(payload).eq('id', editingId);

      if (error) throw error;
      toast({ title: "Berhasil Diperbarui!", description: "Data pendaftar telah berhasil diubah." });
      setIsEditModalOpen(false);
      fetchApplicants();
    } catch (error: any) {
      toast({ title: "Gagal Menyimpan", description: error.message, variant: "destructive" });
    } finally {
      setSavingEdit(false);
    }
  };

  const exportToCSV = () => {
    const headers = [
      "Nama Anak", "Jenis Kelamin", "Usia", "Tempat Lahir", "Tanggal Lahir", "Kelas Tujuan", "Anak Ke", "Status",
      "Nama Ayah", "No Telp Ayah", "Nama Ibu", "No Telp Ibu", "Alamat"
    ];
    const rows = filtered.map(app => {
      const m = app.metadata || {};
      const genderStr = app.gender === 'male' ? 'Laki-laki' : 'Perempuan';
      const ageStr = app.birth_date ? getAgeStr(app.birth_date) : "-";
      const data = [
        app.full_name, genderStr, ageStr, app.birth_place, app.birth_date, m.kelasTujuan || "", app.child_order, app.status,
        m.namaAyah || "", m.telpAyah || "", m.namaIbu || "", m.telpIbu || "", app.address || ""
      ];
      return data.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",");
    });
    const csvContent = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    link.setAttribute("href", URL.createObjectURL(blob));
    link.setAttribute("download", `Data_PPDB_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const filtered = applicants.filter((a) => {
    const matchSearch = search
      ? a.full_name.toLowerCase().includes(search.toLowerCase()) ||
        a.profiles?.name?.toLowerCase().includes(search.toLowerCase()) ||
        a.profiles?.phone?.includes(search)
      : true;
    const matchStatus = statusFilter === "all" || a.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const counts = {
    total: applicants.length,
    pending: applicants.filter((a) => a.status === "pending").length,
    verified: applicants.filter((a) => a.status === "verified").length,
    rejected: applicants.filter((a) => a.status === "rejected").length,
    tka: applicants.filter((a) => a.metadata?.kelasTujuan === "TK A").length,
    tkb: applicants.filter((a) => a.metadata?.kelasTujuan === "TK B").length,
    totalIncome: applicants.reduce((sum, app) => {
      const verifiedPayments = (app.payments || []).filter((p: any) => p.status === 'verified');
      return sum + verifiedPayments.reduce((pSum: number, p: any) => pSum + (p.amount || 0), 0);
    }, 0),
  };

  const inputClass = "w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 bg-white";

  return (
    <div className="space-y-6">
      {/* Komponen Print Tersembunyi */}
      <div className="hidden">
        {printData && <StudentProfilePrint ref={componentRef} data={printData} />}
      </div>

      <div>
        <h2 className="text-xl font-bold text-foreground">Daftar Pendaftar</h2>
        <p className="text-sm text-muted-foreground">Kelola dan verifikasi pendaftaran siswa baru</p>
      </div>
      <Button onClick={exportToCSV} variant="outline" className="flex items-center gap-2 border-teal-200 text-teal-700 hover:bg-teal-50">
        <Download className="h-4 w-4" />
        📥 Export CSV
      </Button>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-4">
        <Card><CardContent className="p-4 flex items-center gap-3"><div className="w-10 h-10 rounded-lg bg-accent flex items-center justify-center"><Users className="h-5 w-5 text-primary" /></div><div><p className="text-2xl font-bold">{counts.total}</p><p className="text-xs text-muted-foreground">Total</p></div></CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-3"><div className="w-10 h-10 rounded-lg bg-blue-50 flex items-center justify-center"><GraduationCap className="h-5 w-5 text-blue-600" /></div><div><p className="text-2xl font-bold">{counts.tka}</p><p className="text-xs text-muted-foreground">TK-A</p></div></CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-3"><div className="w-10 h-10 rounded-lg bg-purple-50 flex items-center justify-center"><GraduationCap className="h-5 w-5 text-purple-600" /></div><div><p className="text-2xl font-bold">{counts.tkb}</p><p className="text-xs text-muted-foreground">TK-B</p></div></CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-3"><div className="w-10 h-10 rounded-lg bg-teal-50 flex items-center justify-center"><Wallet className="h-5 w-5 text-teal-600" /></div><div><p className="text-lg font-bold">Rp {counts.totalIncome.toLocaleString()}</p><p className="text-xs text-muted-foreground">Total Dana</p></div></CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-3"><div className="w-10 h-10 rounded-lg bg-secondary/20 flex items-center justify-center"><Clock className="h-5 w-5 text-secondary" /></div><div><p className="text-2xl font-bold">{counts.pending}</p><p className="text-xs text-muted-foreground">Menunggu</p></div></CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-3"><div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center"><CheckCircle className="h-5 w-5 text-primary" /></div><div><p className="text-2xl font-bold">{counts.verified}</p><p className="text-xs text-muted-foreground">Verifikasi</p></div></CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-3"><div className="w-10 h-10 rounded-lg bg-destructive/10 flex items-center justify-center"><XCircle className="h-5 w-5 text-destructive" /></div><div><p className="text-2xl font-bold">{counts.rejected}</p><p className="text-xs text-muted-foreground">Ditolak</p></div></CardContent></Card>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Cari nama anak atau orang tua..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-full sm:w-[180px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Semua Status</SelectItem>
            <SelectItem value="pending">Menunggu</SelectItem>
            <SelectItem value="verified">Terverifikasi</SelectItem>
            <SelectItem value="rejected">Ditolak</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          <div className="w-full overflow-x-auto">
            <Table className="w-full min-w-[1000px]">
              <TableHeader>
                <TableRow>
                  <TableHead className="whitespace-nowrap">Nama Anak</TableHead>
                  <TableHead className="whitespace-nowrap">TTL</TableHead>
                  <TableHead className="whitespace-nowrap">Orang Tua/Wali</TableHead>
                  <TableHead className="whitespace-nowrap">No. HP (WA)</TableHead>
                  <TableHead className="whitespace-nowrap">Kelas Tujuan</TableHead>
                  <TableHead className="whitespace-nowrap">Status</TableHead>
                  <TableHead className="whitespace-nowrap min-w-[200px]">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((applicant) => {
                  const paymentList = applicant.payments || [];
                  const hasPayment = paymentList.length > 0;
                  const isPaymentVerified = paymentList.some((p: any) => p.status === 'verified');
                  
                  const isTagihanSent = applicant.metadata?.wa_tagihan_sent === true;
                  const isLulusSent = applicant.metadata?.wa_lulus_sent === true;

                  return (
                    <TableRow key={applicant.id}>
                      
                      {/* KOLOM: NAMA ANAK */}
                      <TableCell className="whitespace-nowrap">
                        <div className="leading-tight">
                          <p className="text-sm font-medium text-teal-950">{applicant.full_name}</p>
                          <p className="text-[11px] text-muted-foreground mt-1">
                            {applicant.gender === 'male' ? 'Laki-laki' : applicant.gender === 'female' ? 'Perempuan' : applicant.gender}
                            {applicant.birth_date ? `, ${getAgeStr(applicant.birth_date)}` : ''}
                          </p>
                        </div>
                      </TableCell>
                      
                      {/* KOLOM: TTL */}
                      <TableCell className="whitespace-nowrap">
                        <div className="leading-tight">
                          <p className="text-sm font-medium text-gray-900">
                            {applicant.birth_date 
                              ? new Date(applicant.birth_date).toLocaleDateString("id-ID", { day: 'numeric', month: 'long', year: 'numeric' }) 
                              : "-"}
                          </p>
                          <p className="text-[11px] text-gray-500 mt-1">
                            {applicant.birth_place || "-"}
                          </p>
                        </div>
                      </TableCell>

                      {/* KOLOM: ORANG TUA */}
                      <TableCell className="whitespace-nowrap">
                        {(() => {
                          const ayah = applicant.metadata?.namaAyah;
                          const ibu = applicant.metadata?.namaIbu;
                          
                          if (ayah || ibu) {
                            return (
                              <div className="leading-tight">
                                {ayah && <p className="text-sm font-medium text-gray-900">{ayah} {ibu ? " /" : ""}</p>}
                                {ibu && <p className="text-[11px] text-gray-500 mt-1">{ibu}</p>}
                              </div>
                            );
                          }
                          return <span className="text-sm text-gray-500">{applicant.profiles?.name || "-"}</span>;
                        })()}
                      </TableCell>
                      
                      {/* KOLOM: NO HP (WA) */}
                      <TableCell className="whitespace-nowrap text-sm font-medium">
                        {(() => {
                          const phone = applicant.profiles?.phone || applicant.metadata?.telpAyah || applicant.metadata?.telpIbu;
                          if (!phone) return <span className="text-muted-foreground">-</span>;
                          const waLink = `https://wa.me/${formatPhoneForWA(phone)}`;
                          return (
                            <a href={waLink} target="_blank" rel="noopener noreferrer" className="text-teal-600 hover:text-teal-800 hover:underline flex items-center gap-1 w-fit">
                              {phone} <ExternalLink className="w-3 h-3" />
                            </a>
                          );
                        })()}
                      </TableCell>

                      {/* KOLOM: KELAS TUJUAN */}
                      <TableCell className="whitespace-nowrap">
                        <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200 uppercase text-[10px]">
                          {applicant.metadata?.kelasTujuan || "-"}
                        </Badge>
                      </TableCell>

                      <TableCell className="whitespace-nowrap">
                        <Badge variant={statusConfig[applicant.status].variant}>
                          {statusConfig[applicant.status].label}
                        </Badge>
                      </TableCell>
                      
                      <TableCell className="whitespace-nowrap">
                        <div className="flex items-center gap-1.5 flex-nowrap">
                          <Button size="sm" variant="outline" title="Cetak Profil Murid" className="text-gray-700 border-gray-200 hover:bg-gray-100 h-8 w-8 p-0 shrink-0" onClick={() => triggerPrint(applicant)}>
                            <Printer className="h-4 w-4" />
                          </Button>

                          <Button size="sm" variant="outline" title="Detail & Edit Data" className="text-blue-600 border-blue-200 hover:bg-blue-50 h-8 w-8 p-0 shrink-0" onClick={() => handleEditClick(applicant)}>
                            <Edit className="h-4 w-4" />
                          </Button>

                          {applicant.profiles?.user_id && (
                            <Button
                              size="sm"
                              variant="outline"
                              title="Reset Password Ortu (Default: 123456)"
                              className="text-amber-700 border-amber-200 hover:bg-amber-50 h-8 w-8 p-0 shrink-0"
                              onClick={() => handleResetParentPassword(applicant)}
                            >
                              <KeyRound className="h-4 w-4" />
                            </Button>
                          )}

                          <Button 
                            size="sm" 
                            variant={hasPayment ? "default" : "outline"} 
                            title={isPaymentVerified ? "Pembayaran Lunas & Terverifikasi" : hasPayment ? "Menunggu Verifikasi Admin" : "Input Bayar (WA)"} 
                            className={`h-8 w-8 p-0 shrink-0 transition-colors ${
                              isPaymentVerified 
                                ? "bg-teal-600 hover:bg-teal-700 text-white border-none" 
                                : hasPayment 
                                  ? "bg-amber-500 hover:bg-amber-600 text-white border-none" 
                                  : "text-indigo-600 border-indigo-200 hover:bg-indigo-50"
                            }`} 
                            onClick={() => handleOpenPayModal(applicant)}
                          >
                            <Wallet className="h-4 w-4" />
                          </Button>

                          {/* AREA LOGIKA PROTEKSI TOMBOL VERIFIKASI */}
                          {applicant.status === "pending" && (
                            <>
                              <Button 
                                size="sm" 
                                variant="outline" 
                                title={isPaymentVerified ? "Verifikasi Pendaftar" : "Tidak bisa diverifikasi: Pembayaran belum selesai/dikonfirmasi"} 
                                className={`h-8 w-8 p-0 shrink-0 transition-all ${
                                  isPaymentVerified 
                                    ? "text-primary border-primary/30 hover:bg-primary/10" 
                                    : "text-gray-300 border-gray-200 opacity-60 cursor-not-allowed bg-gray-50"
                                }`} 
                                onClick={() => {
                                  if (!isPaymentVerified) {
                                    toast({ 
                                      title: "Akses Ditolak", 
                                      description: "Pastikan pembayaran (ikon dompet) sudah diinput & dikonfirmasi (hijau) sebelum memverifikasi pendaftar.", 
                                      variant: "destructive" 
                                    });
                                    return;
                                  }
                                  updateStatus(applicant.id, "verified");
                                }}
                              >
                                <CheckCircle className="h-4 w-4" />
                              </Button>
                              <Button size="sm" variant="outline" title="Tolak" className="text-destructive border-destructive/30 hover:bg-destructive/10 h-8 w-8 p-0 shrink-0" onClick={() => updateStatus(applicant.id, "rejected")}>
                                <XCircle className="h-4 w-4" />
                              </Button>
                            </>
                          )}
                          
                          <Button 
                            size="sm" 
                            variant={isTagihanSent ? "default" : "outline"} 
                            title={isTagihanSent ? "Pesan Tagihan WA Sudah Dikirim" : "Kirim Tagihan WA"} 
                            className={`h-8 px-2 gap-1 shrink-0 transition-colors ${
                              isTagihanSent 
                                ? "bg-teal-600 hover:bg-teal-700 text-white border-none" 
                                : "text-amber-600 border-amber-200 hover:bg-amber-50"
                            }`} 
                            onClick={() => sendWAMessage(applicant, "tagihan")}
                          >
                            <MessageSquare className="h-3.5 w-3.5" />
                            <span className="text-[10px] uppercase font-bold">Tagihan</span>
                          </Button>

                          <Button 
                            size="sm" 
                            variant={isLulusSent ? "default" : "outline"} 
                            title={isLulusSent ? "Pesan Kelulusan WA Sudah Dikirim" : "Kirim Kelulusan WA"} 
                            className={`h-8 px-2 gap-1 shrink-0 transition-colors ${
                              isLulusSent 
                                ? "bg-teal-600 hover:bg-teal-700 text-white border-none" 
                                : "text-teal-600 border-teal-200 hover:bg-teal-50"
                            }`} 
                            onClick={() => sendWAMessage(applicant, "penerimaan")}
                          >
                            <MessageSquare className="h-3.5 w-3.5" />
                            <span className="text-[10px] uppercase font-bold">Lulus</span>
                          </Button>

                          <Button size="sm" variant="outline" title="Hapus Peserta" className="text-red-600 border-red-200 hover:bg-red-50 h-8 w-8 p-0 shrink-0" onClick={() => handleDelete(applicant)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
                {filtered.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                      {loading ? "Memuat data..." : "Belum ada pendaftar."}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* ================= MODAL INPUT BAYAR MANUAL (WA) ================= */}
      {isPayModalOpen && (
        <div className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
            <div className="p-5 border-b bg-indigo-50 flex items-center justify-between">
              <h3 className="font-bold text-indigo-900 flex items-center gap-2">
                <Wallet className="w-5 h-5"/> Catat Pembayaran (WA)
              </h3>
              <button onClick={() => setIsPayModalOpen(false)} className="text-gray-400 hover:text-red-500">
                <XCircle className="w-6 h-6"/>
              </button>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-sm text-gray-600 italic text-center">
                Masukkan data transfer yang dikirim orang tua <b>{payData.childName}</b> via WA.
              </p>
              <div>
                <label className="block text-xs font-bold text-gray-500 mb-1">NOMINAL (RP)</label>
                <input type="number" className={inputClass} value={payData.amount} onChange={e => setPayData({...payData, amount: e.target.value})} placeholder="Contoh: 200000"/>
              </div>
              
              <div>
                <label className="block text-xs font-bold text-gray-500 mb-1">BUKTI TRANSFER (OPSIONAL)</label>
                <div className="flex items-center gap-2 w-full">
                  <UploadCloud className="w-5 h-5 text-gray-400 shrink-0" />
                  <input 
                    type="file" 
                    accept="image/*,.pdf" 
                    onChange={e => setPayFile(e.target.files?.[0] || null)} 
                    className="flex h-10 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm file:border-0 file:bg-indigo-50 file:text-indigo-700 file:font-semibold file:mr-3 hover:file:bg-indigo-100 cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500" 
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-500 mb-1">CATATAN ADMIN</label>
                <textarea rows={2} className={inputClass} value={payData.note} onChange={e => setPayData({...payData, note: e.target.value})} />
              </div>
            </div>
            <div className="p-4 border-t bg-gray-50 flex justify-end gap-3">
              <Button variant="outline" onClick={() => setIsPayModalOpen(false)}>Batal</Button>
              <Button className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold" onClick={handleSavePayment} disabled={isSubmittingPay}>
                {isSubmittingPay ? "Mengunggah..." : "Simpan Pembayaran"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL EDIT DATA & DOKUMEN ================= */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-gray-50 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
            <div className="p-5 border-b bg-white flex items-center justify-between">
              <h3 className="text-xl font-bold text-teal-800 flex items-center gap-2">
                <Edit className="w-5 h-5" /> Detail & Edit Data Pendaftar
              </h3>
              <button onClick={() => setIsEditModalOpen(false)} className="text-gray-400 hover:text-red-500">
                <XCircle className="w-6 h-6" />
              </button>
            </div>
            
            <div className="p-6 overflow-y-auto space-y-6">
              
              {/* Seksi Dokumen Upload */}
              <div className="bg-teal-50 p-5 rounded-xl border border-teal-100 shadow-sm">
                <h4 className="font-bold text-teal-800 mb-4 border-b border-teal-200 pb-2 flex items-center gap-2">
                  <FileText className="w-4 h-4" /> Dokumen Lampiran (Bukti)
                </h4>
                <div className="flex flex-wrap gap-3">
                  {editData.foto ? <a href={editData.foto} target="_blank" rel="noopener noreferrer" className="px-4 py-2 bg-white rounded-lg shadow text-teal-700 text-sm font-bold border hover:bg-teal-100 flex items-center gap-2">Pas Foto <ExternalLink className="w-3 h-3"/></a> : <span className="text-sm text-gray-400 border px-3 py-1 rounded">Foto ❌</span>}
                  {editData.kk ? <a href={editData.kk} target="_blank" rel="noopener noreferrer" className="px-4 py-2 bg-white rounded-lg shadow text-teal-700 text-sm font-bold border hover:bg-teal-100 flex items-center gap-2">Kartu Keluarga <ExternalLink className="w-3 h-3"/></a> : <span className="text-sm text-gray-400 border px-3 py-1 rounded">KK ❌</span>}
                  {editData.akte ? <a href={editData.akte} target="_blank" rel="noopener noreferrer" className="px-4 py-2 bg-white rounded-lg shadow text-teal-700 text-sm font-bold border hover:bg-teal-100 flex items-center gap-2">Akte Lahir <ExternalLink className="w-3 h-3"/></a> : <span className="text-sm text-gray-400 border px-3 py-1 rounded">Akte ❌</span>}
                  {editData.ktp_ayah ? <a href={editData.ktp_ayah} target="_blank" rel="noopener noreferrer" className="px-4 py-2 bg-white rounded-lg shadow text-teal-700 text-sm font-bold border hover:bg-teal-100 flex items-center gap-2">KTP Ayah <ExternalLink className="w-3 h-3"/></a> : <span className="text-sm text-gray-400 border px-3 py-1 rounded">KTP Ayah ❌</span>}
                  {editData.ktp_ibu ? <a href={editData.ktp_ibu} target="_blank" rel="noopener noreferrer" className="px-4 py-2 bg-white rounded-lg shadow text-teal-700 text-sm font-bold border hover:bg-teal-100 flex items-center gap-2">KTP Ibu <ExternalLink className="w-3 h-3"/></a> : <span className="text-sm text-gray-400 border px-3 py-1 rounded">KTP Ibu ❌</span>}
                </div>
              </div>

              {/* Seksi Data Anak */}
              <div className="bg-white p-5 rounded-xl border border-gray-100 shadow-sm">
                <h4 className="font-bold text-gray-700 mb-4 border-b pb-2">Identitas Anak</h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div><label className="block text-[10px] font-bold text-gray-400 mb-1 uppercase">Kelas Tujuan</label><input type="text" className={inputClass} value={editData.kelasTujuan} onChange={e => setEditData({...editData, kelasTujuan: e.target.value})} /></div>
                  <div className="md:col-span-2"><label className="block text-[10px] font-bold text-gray-400 mb-1 uppercase">Nama Lengkap</label><input type="text" className={inputClass} value={editData.full_name} onChange={e => setEditData({...editData, full_name: e.target.value})} /></div>
                  <div><label className="block text-[10px] font-bold text-gray-400 mb-1 uppercase">Nama Panggilan</label><input type="text" className={inputClass} value={editData.namaPanggilan} onChange={e => setEditData({...editData, namaPanggilan: e.target.value})} /></div>
                  <div><label className="block text-[10px] font-bold text-gray-400 mb-1 uppercase">NIK Anak</label><input type="text" className={inputClass} value={editData.nikAnak} onChange={e => setEditData({...editData, nikAnak: e.target.value})} /></div>
                  <div><label className="block text-[10px] font-bold text-gray-400 mb-1 uppercase">Jenis Kelamin</label><select className={inputClass} value={editData.gender} onChange={e => setEditData({...editData, gender: e.target.value})}><option value="">Pilih...</option><option value="male">Laki-laki</option><option value="female">Perempuan</option></select></div>
                  <div><label className="block text-[10px] font-bold text-gray-400 mb-1 uppercase">Tempat Lahir</label><input type="text" className={inputClass} value={editData.birth_place} onChange={e => setEditData({...editData, birth_place: e.target.value})} /></div>
                  <div><label className="block text-[10px] font-bold text-gray-400 mb-1 uppercase">Tanggal Lahir</label><input type="date" className={inputClass} value={editData.birth_date} onChange={e => setEditData({...editData, birth_date: e.target.value})} /></div>
                  <div><label className="block text-[10px] font-bold text-gray-400 mb-1 uppercase">Status Anak</label><input type="text" className={inputClass} value={editData.statusAnak} onChange={e => setEditData({...editData, statusAnak: e.target.value})} /></div>
                  <div><label className="block text-[10px] font-bold text-gray-400 mb-1 uppercase">Anak Ke</label><input type="number" className={inputClass} value={editData.anakKe} onChange={e => setEditData({...editData, anakKe: e.target.value})} /></div>
                  <div><label className="block text-[10px] font-bold text-gray-400 mb-1 uppercase">Jml Saudara</label><input type="number" className={inputClass} value={editData.jumlahSaudara} onChange={e => setEditData({...editData, jumlahSaudara: e.target.value})} /></div>
                  <div><label className="block text-[10px] font-bold text-gray-400 mb-1 uppercase">Tinggal Bersama</label><input type="text" className={inputClass} value={editData.tinggalBersama} onChange={e => setEditData({...editData, tinggalBersama: e.target.value})} /></div>
                  <div><label className="block text-[10px] font-bold text-gray-400 mb-1 uppercase">Asal Sekolah</label><input type="text" className={inputClass} value={editData.asalSekolah} onChange={e => setEditData({...editData, asalSekolah: e.target.value})} /></div>
                  <div className="md:col-span-2"><label className="block text-[10px] font-bold text-gray-400 mb-1 uppercase">Riwayat Tilawah / Mengaji</label><input type="text" className={inputClass} value={editData.riwayatTilawah} onChange={e => setEditData({...editData, riwayatTilawah: e.target.value})} /></div>
                </div>
              </div>

              {/* Seksi Data Orang Tua */}
              <div className="bg-white p-5 rounded-xl border border-gray-100 shadow-sm">
                <h4 className="font-bold text-gray-700 mb-4 border-b pb-2">Identitas Ayah & Ibu</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
                  <div className="space-y-3 bg-blue-50/30 p-3 rounded-lg border border-blue-50">
                    <div><label className="block text-[10px] font-bold text-gray-500 mb-1 uppercase">Nama Ayah</label><input type="text" className={inputClass} value={editData.namaAyah} onChange={e => setEditData({...editData, namaAyah: e.target.value})} /></div>
                    <div><label className="block text-[10px] font-bold text-gray-500 mb-1 uppercase">NIK Ayah</label><input type="text" className={inputClass} value={editData.nikAyah} onChange={e => setEditData({...editData, nikAyah: e.target.value})} /></div>
                    <div><label className="block text-[10px] font-bold text-gray-500 mb-1 uppercase">No. HP Ayah</label><input type="text" className={inputClass} value={editData.telpAyah} onChange={e => setEditData({...editData, telpAyah: e.target.value})} /></div>
                    <div><label className="block text-[10px] font-bold text-gray-500 mb-1 uppercase">Pekerjaan Ayah</label><input type="text" className={inputClass} value={editData.pekerjaanAyah} onChange={e => setEditData({...editData, pekerjaanAyah: e.target.value})} /></div>
                  </div>
                  <div className="space-y-3 bg-pink-50/30 p-3 rounded-lg border border-pink-50">
                    <div><label className="block text-[10px] font-bold text-gray-500 mb-1 uppercase">Nama Ibu</label><input type="text" className={inputClass} value={editData.namaIbu} onChange={e => setEditData({...editData, namaIbu: e.target.value})} /></div>
                    <div><label className="block text-[10px] font-bold text-gray-500 mb-1 uppercase">NIK Ibu</label><input type="text" className={inputClass} value={editData.nikIbu} onChange={e => setEditData({...editData, nikIbu: e.target.value})} /></div>
                    <div><label className="block text-[10px] font-bold text-gray-500 mb-1 uppercase">No. HP Ibu</label><input type="text" className={inputClass} value={editData.telpIbu} onChange={e => setEditData({...editData, telpIbu: e.target.value})} /></div>
                    <div><label className="block text-[10px] font-bold text-gray-500 mb-1 uppercase">Pekerjaan Ibu</label><input type="text" className={inputClass} value={editData.pekerjaanIbu} onChange={e => setEditData({...editData, pekerjaanIbu: e.target.value})} /></div>
                  </div>
                  
                  <div className="md:col-span-2">
                    <label className="block text-[10px] font-bold text-gray-500 mb-1 uppercase">Alamat Lengkap (Keluarga)</label>
                    <textarea rows={2} className={inputClass} value={editData.address} onChange={e => setEditData({...editData, address: e.target.value})} />
                  </div>
                </div>
              </div>
            </div>

            <div className="p-4 border-t bg-gray-50 flex justify-end gap-3 rounded-b-2xl">
              <Button variant="outline" onClick={() => setIsEditModalOpen(false)}>Tutup</Button>
              <Button className="bg-teal-600 hover:bg-teal-700 text-white font-bold px-8" onClick={handleSaveEdit} disabled={savingEdit}>
                {savingEdit ? "Menyimpan..." : "Simpan Perubahan"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}