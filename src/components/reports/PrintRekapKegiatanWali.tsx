import { formatPoin, WALI_STATUS_META, type WaliPresensiStatus } from "@/lib/kegiatanWaliPoints";

function escHtml(str: string | null | undefined): string {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function basePrintShell(title: string, bodyHtml: string): string {
  const logoUrl = `${window.location.origin}/logo-192x192.png`;
  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>${escHtml(title)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
  <style>
    @page { size: 215mm 330mm; margin: 10mm; }
    * { box-sizing: border-box; color: #000000; }
    body {
      font-family: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
      font-size: 10pt;
      line-height: 1.35;
      margin: 0;
      padding: 12px;
      background: #ffffff;
    }
    .no-print {
      position: sticky;
      top: 0;
      z-index: 20;
      display: flex;
      gap: 8px;
      justify-content: flex-end;
      background: #f8fafc;
      border-bottom: 1px solid #cbd5e1;
      padding: 8px 12px;
      margin: -12px -12px 14px -12px;
    }
    .btn {
      border: 1px solid #0f766e;
      background: #0f766e;
      color: #ffffff !important;
      padding: 6px 14px;
      border-radius: 8px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .btn-sec {
      border: 1px solid #94a3b8;
      background: #ffffff;
      color: #000000 !important;
      padding: 6px 14px;
      border-radius: 8px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    @media print {
      body { padding: 0; }
      .no-print { display: none !important; }
      .page-break { page-break-before: always; break-before: page; }
    }
    .doc-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 2px solid #000000;
      padding-bottom: 8px;
      margin-bottom: 12px;
    }
    .school-name { font-size: 13pt; font-weight: 800; letter-spacing: 0.3px; margin: 0; }
    .doc-title { font-size: 11pt; font-weight: 700; margin: 2px 0 0 0; text-decoration: underline; }
    .logo { width: 48px; height: 48px; object-fit: contain; }
    .meta-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 4px 18px;
      margin-bottom: 10px;
      font-size: 9.5pt;
    }
    .meta-row { display: flex; gap: 6px; }
    .meta-label { min-width: 115px; font-weight: 600; }
    table { width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 9.5pt; }
    thead { display: table-header-group; }
    tr { break-inside: avoid; page-break-inside: avoid; }
    th, td { border: 1px solid #000000; padding: 5px 7px; vertical-align: middle; }
    th { background: #f1f5f9; font-weight: 700; text-align: left; }
    .center { text-align: center; }
    .right { text-align: right; }
    .cb-wrap { display: flex; flex-direction: column; gap: 4px; }
    .cb-item { display: flex; align-items: center; gap: 6px; font-size: 9pt; }
    .cb-box { display: inline-block; width: 12px; height: 12px; border: 1.3px solid #000000; flex-shrink: 0; }
    .summary-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 8px;
      margin: 8px 0 12px 0;
    }
    .summary-card {
      border: 1px solid #000000;
      padding: 6px 8px;
      text-align: center;
    }
    .summary-label { font-size: 8.5pt; font-weight: 600; }
    .summary-val { font-size: 13pt; font-weight: 800; margin-top: 2px; }
    .top3 { background: #fefce8; font-weight: 700; }
    .sig-wrap { margin-top: 22px; page-break-inside: avoid; break-inside: avoid; }
    .sig-date { text-align: right; font-size: 9.5pt; margin-bottom: 10px; }
    .sig-cols { display: grid; grid-template-columns: 1fr 1fr; gap: 32px; text-align: center; font-size: 9.5pt; }
    .sig-space { height: 21mm; }
    .sig-line { border-top: 1px solid #000000; display: inline-block; min-width: 170px; padding-top: 3px; font-weight: 700; }
    .footnote { margin-top: 8px; font-size: 8.5pt; }
  </style>
</head>
<body>
  <div class="no-print">
    <button class="btn" onclick="window.print()">Cetak / Simpan PDF</button>
    <button class="btn-sec" onclick="window.close()">Tutup</button>
  </div>
  ${bodyHtml.replace(/__LOGO_URL__/g, logoUrl)}
</body>
</html>`;
}

export function openPrintWindow(html: string): void {
  const win = window.open("", "_blank");
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
}

export interface ManualSheetRow {
  studentName: string;
  parentNames: string;
  className: string;
}

export function buildFormAbsensiManualHtml(params: {
  judul: string;
  tanggal: string;
  kelasLabel: string;
  tahunAjaran: string;
  rows: ManualSheetRow[];
}): string {
  const trs = params.rows
    .map(
      (r, idx) => `
      <tr>
        <td class="center" style="width:32px">${idx + 1}</td>
        <td>${escHtml(r.studentName)}</td>
        <td>${escHtml(r.parentNames)}</td>
        <td style="width:92px">
          <div class="cb-wrap">
            <span class="cb-item"><span class="cb-box"></span> Ayah</span>
            <span class="cb-item"><span class="cb-box"></span> Ibu</span>
          </div>
        </td>
        <td style="width:120px"></td>
      </tr>`
    )
    .join("");

  const body = `
    <div class="doc-header">
      <div>
        <p class="school-name">TK/PAUD TUNAS GENQUPA</p>
        <p class="doc-title">DAFTAR HADIR WALI MURID</p>
      </div>
      <img src="__LOGO_URL__" alt="Logo" class="logo" />
    </div>
    <div class="meta-grid">
      <div class="meta-row"><span class="meta-label">Nama Kegiatan</span><span>: ${escHtml(params.judul)}</span></div>
      <div class="meta-row"><span class="meta-label">Kelas / Kelompok</span><span>: ${escHtml(params.kelasLabel)}</span></div>
      <div class="meta-row"><span class="meta-label">Tanggal Kegiatan</span><span>: ${escHtml(params.tanggal)}</span></div>
      <div class="meta-row"><span class="meta-label">Tahun Ajaran</span><span>: ${escHtml(params.tahunAjaran || "...................")}</span></div>
    </div>
    <table>
      <thead>
        <tr>
          <th class="center" style="width:32px">No</th>
          <th>Nama Siswa</th>
          <th>Nama Orang Tua</th>
          <th style="width:92px">Kehadiran</th>
          <th style="width:120px">TTD / Paraf</th>
        </tr>
      </thead>
      <tbody>${trs}</tbody>
    </table>`;

  return basePrintShell(`Daftar Hadir - ${params.judul}`, body);
}

export interface PresensiPrintRow {
  parentName: string;
  studentAndClass: string;
  statusAyah: string;
  statusIbu: string;
  poin: number;
  waktuPresensi: string;
}

export function buildPresensiKegiatanHtml(params: {
  judul: string;
  tanggal: string;
  lokasi: string;
  tahunAjaran: string;
  summary: { total: number; hadir: number; online: number; udzur: number };
  rows: PresensiPrintRow[];
  tanggalCetak: string;
}): string {
  const trs = params.rows
    .map((r, idx) => {
      const sA = WALI_STATUS_META[r.statusAyah as WaliPresensiStatus]?.shortLabel ?? "Tidak Hadir";
      const sI = WALI_STATUS_META[r.statusIbu as WaliPresensiStatus]?.shortLabel ?? "Tidak Hadir";
      return `
      <tr>
        <td class="center" style="width:32px">${idx + 1}</td>
        <td>${escHtml(r.parentName)}</td>
        <td>${escHtml(r.studentAndClass)}</td>
        <td>Ayah: ${escHtml(sA)}<br/>Ibu: ${escHtml(sI)}</td>
        <td class="center">${formatPoin(r.poin)}</td>
        <td class="center">${escHtml(r.waktuPresensi)}</td>
      </tr>`;
    })
    .join("");

  const body = `
    <div class="doc-header">
      <div>
        <p class="school-name">TK/PAUD TUNAS GENQUPA</p>
        <p class="doc-title">LAPORAN PRESENSI KEGIATAN WALI MURID</p>
      </div>
      <img src="__LOGO_URL__" alt="Logo" class="logo" />
    </div>
    <div class="meta-grid">
      <div class="meta-row"><span class="meta-label">Nama Kegiatan</span><span>: ${escHtml(params.judul)}</span></div>
      <div class="meta-row"><span class="meta-label">Lokasi</span><span>: ${escHtml(params.lokasi || "-")}</span></div>
      <div class="meta-row"><span class="meta-label">Tanggal</span><span>: ${escHtml(params.tanggal)}</span></div>
      <div class="meta-row"><span class="meta-label">Tahun Ajaran</span><span>: ${escHtml(params.tahunAjaran || "-")}</span></div>
    </div>
    <div class="summary-grid">
      <div class="summary-card"><div class="summary-label">Total Respon</div><div class="summary-val">${params.summary.total}</div></div>
      <div class="summary-card"><div class="summary-label">Hadir Langsung</div><div class="summary-val">${params.summary.hadir}</div></div>
      <div class="summary-card"><div class="summary-label">Hadir Online</div><div class="summary-val">${params.summary.online}</div></div>
      <div class="summary-card"><div class="summary-label">Udzur Syar'i</div><div class="summary-val">${params.summary.udzur}</div></div>
    </div>
    <table>
      <thead>
        <tr>
          <th class="center" style="width:32px">No</th>
          <th>Nama Orang Tua</th>
          <th>Nama Siswa &amp; Kelas</th>
          <th>Status Ayah &amp; Ibu</th>
          <th class="center" style="width:55px">Poin</th>
          <th class="center" style="width:110px">Waktu Presensi</th>
        </tr>
      </thead>
      <tbody>${trs}</tbody>
    </table>
    <div class="sig-wrap">
      <div class="sig-date">Pandeglang, ${escHtml(params.tanggalCetak)}</div>
      <div class="sig-cols">
        <div>
          <div>Sekretaris / Admin</div>
          <div class="sig-space"></div>
          <div class="sig-line">( ........................................ )</div>
        </div>
        <div>
          <div>Kepala Sekolah TK/PAUD Tunas GenQuPa</div>
          <div class="sig-space"></div>
          <div class="sig-line">( ........................................ )</div>
        </div>
      </div>
    </div>`;

  return basePrintShell(`Presensi - ${params.judul}`, body);
}

export interface RekapSemesterPrintRow {
  rank: number;
  parentName: string;
  studentAndClass: string;
  hadir: number;
  online: number;
  udzur: number;
  totalPartisipasi: number;
  totalPoin: number;
}

export function buildRekapSemesterWaliHtml(params: {
  semester: string;
  tahunAjaran: string;
  rows: RekapSemesterPrintRow[];
  tanggalCetak: string;
}): string {
  const trs = params.rows
    .map(
      (r) => `
      <tr class="${r.rank <= 3 ? "top3" : ""}">
        <td class="center" style="width:58px">#${r.rank}</td>
        <td>${escHtml(r.parentName)}</td>
        <td>${escHtml(r.studentAndClass)}</td>
        <td class="center">${r.hadir}</td>
        <td class="center">${r.online}</td>
        <td class="center">${r.udzur}</td>
        <td class="center">${r.totalPartisipasi}</td>
        <td class="center"><strong>${formatPoin(r.totalPoin)}</strong></td>
      </tr>`
    )
    .join("");

  const body = `
    <div class="doc-header">
      <div>
        <p class="school-name">TK/PAUD TUNAS GENQUPA</p>
        <p class="doc-title">REKAP &amp; PERINGKAT WALI MURID TERBAIK</p>
      </div>
      <img src="__LOGO_URL__" alt="Logo" class="logo" />
    </div>
    <div class="meta-grid">
      <div class="meta-row"><span class="meta-label">Semester</span><span>: ${escHtml(params.semester)}</span></div>
      <div class="meta-row"><span class="meta-label">Tahun Ajaran</span><span>: ${escHtml(params.tahunAjaran)}</span></div>
    </div>
    <table>
      <thead>
        <tr>
          <th class="center" style="width:58px">Peringkat</th>
          <th>Nama Orang Tua</th>
          <th>Nama Siswa &amp; Kelas</th>
          <th class="center" style="width:52px">Hadir</th>
          <th class="center" style="width:52px">Online</th>
          <th class="center" style="width:52px">Udzur</th>
          <th class="center" style="width:76px">Partisipasi</th>
          <th class="center" style="width:68px">Total Poin</th>
        </tr>
      </thead>
      <tbody>${trs}</tbody>
    </table>
    <p class="footnote">
      Keterangan Poin (per Ayah / per Ibu pada kegiatan berpoin): Hadir Langsung = 2 • Hadir Online = 1 • Udzur Syar'i = 0,5 • Tanpa Keterangan = 0 (Maks. 4 poin/kegiatan).
    </p>
    <div class="sig-wrap">
      <div class="sig-date">Pandeglang, ${escHtml(params.tanggalCetak)}</div>
      <div class="sig-cols">
        <div>
          <div>Koordinator Kegiatan</div>
          <div class="sig-space"></div>
          <div class="sig-line">( ........................................ )</div>
        </div>
        <div>
          <div>Kepala Sekolah TK/PAUD Tunas GenQuPa</div>
          <div class="sig-space"></div>
          <div class="sig-line">( ........................................ )</div>
        </div>
      </div>
    </div>`;

  return basePrintShell(`Rekap Wali Murid Terbaik - ${params.semester} ${params.tahunAjaran}`, body);
}
