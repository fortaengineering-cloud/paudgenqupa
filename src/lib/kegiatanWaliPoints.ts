export type WaliPresensiStatus = "hadir" | "hadir_online" | "udzur" | "tidak_hadir";

export const WALI_STATUS_META: Record<
  WaliPresensiStatus,
  { label: string; shortLabel: string; poin: number }
> = {
  hadir: { label: "Hadir Langsung", shortLabel: "Hadir", poin: 2 },
  hadir_online: { label: "Hadir Online", shortLabel: "Online", poin: 1 },
  udzur: { label: "Udzur Syar'i", shortLabel: "Udzur", poin: 0.5 },
  tidak_hadir: { label: "Tidak Hadir", shortLabel: "Tidak Hadir", poin: 0 },
};

export function calcParentPoint(
  status: string | null | undefined,
  isPointEnabled: boolean,
  isOnlineAvailable: boolean
): number {
  if (!isPointEnabled) return 0;
  if (status === "hadir") return 2;
  if (status === "hadir_online") return isOnlineAvailable ? 1 : 0;
  if (status === "udzur") return 0.5;
  return 0;
}

export function calcTotalKegiatanPoin(
  statusAyah: string | null | undefined,
  statusIbu: string | null | undefined,
  isPointEnabled: boolean,
  isOnlineAvailable: boolean
): number {
  if (!isPointEnabled) return 0;
  return (
    calcParentPoint(statusAyah, true, isOnlineAvailable) +
    calcParentPoint(statusIbu, true, isOnlineAvailable)
  );
}

export function formatPoin(val: number): string {
  const num = Number(val) || 0;
  const rounded = Math.round(num * 10) / 10;
  if (Number.isInteger(rounded)) return String(rounded);
  return rounded.toFixed(1).replace(".", ",");
}

export function buildStatusSummary(statusAyah: string, statusIbu: string): string {
  const a = WALI_STATUS_META[statusAyah as WaliPresensiStatus]?.shortLabel ?? "Tidak Hadir";
  const i = WALI_STATUS_META[statusIbu as WaliPresensiStatus]?.shortLabel ?? "Tidak Hadir";
  return `Ayah: ${a} | Ibu: ${i}`;
}
