export interface BiodataChangeEntry {
  field: string;
  label: string;
  oldValue: string;
  newValue: string;
  changedAt: string;
}

export interface StudentBiodataSnapshot {
  full_name?: string | null;
  nickname?: string | null;
  gender?: string | null;
  birth_place?: string | null;
  birth_date?: string | null;
  address?: string | null;
  photo_url?: string | null;
}

const FIELD_LABELS: Record<keyof StudentBiodataSnapshot, string> = {
  full_name: "Nama Lengkap",
  nickname: "Nama Panggilan",
  gender: "Jenis Kelamin",
  birth_place: "Tempat Lahir",
  birth_date: "Tanggal Lahir",
  address: "Alamat",
  photo_url: "Foto 4×6",
};

export function diffStudentBiodata(
  prev: StudentBiodataSnapshot,
  next: StudentBiodataSnapshot,
  changedAt: string = new Date().toISOString()
): BiodataChangeEntry[] {
  const entries: BiodataChangeEntry[] = [];
  (Object.keys(FIELD_LABELS) as Array<keyof StudentBiodataSnapshot>).forEach((key) => {
    const oldVal = (prev[key] ?? "").toString().trim();
    const newVal = (next[key] ?? "").toString().trim();
    if (oldVal !== newVal) {
      entries.push({
        field: key,
        label: FIELD_LABELS[key],
        oldValue: oldVal || "-",
        newValue: newVal || "-",
        changedAt,
      });
    }
  });
  return entries;
}

export function mergeChangeHistory(
  existing: unknown,
  newEntries: BiodataChangeEntry[],
  maxEntries = 50
): BiodataChangeEntry[] {
  const prevList = Array.isArray(existing)
    ? (existing.filter(
        (item): item is BiodataChangeEntry =>
          Boolean(item) &&
          typeof item === "object" &&
          "field" in item &&
          "changedAt" in item
      ) as BiodataChangeEntry[])
    : [];
  return [...newEntries, ...prevList].slice(0, maxEntries);
}

export function buildPreFilledPpdbData(
  student: StudentBiodataSnapshot & { id: string; metadata?: unknown },
  targetClass = "TK B"
): Record<string, unknown> {
  const meta = (student.metadata ?? {}) as Record<string, unknown>;
  return {
    ...meta,
    namaLengkap: student.full_name || "",
    namaPanggilan: student.nickname || (meta.namaPanggilan as string) || "",
    jenisKelamin: student.gender || "",
    tempatLahir: student.birth_place || "",
    tanggalLahir: student.birth_date || "",
    alamat: student.address || (meta.alamat as string) || "",
    kelasTujuan: targetClass,
    isDaftarUlang: true,
    previousStudentId: student.id,
  };
}
