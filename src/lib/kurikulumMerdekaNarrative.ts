export interface KurikulumMerdekaNarratives {
  agama: string;
  jati_diri: string;
  literasi_steam: string;
  projek: string;
}

export interface NarrativeIndicatorInput {
  id: string;
  category: string;
  sub_category?: string | null;
  title_id: string;
}

export interface NarrativeScoreInput {
  score: string;
}

const HIGH_SCORES = new Set([
  "BSB",
  "BSH",
  "Praktik Keseharian",
  "Mencoba",
  "Inisiatif Sendiri",
]);

const DEVELOPING_SCORES = new Set([
  "BB",
  "MB",
  "Perlu Bimbingan",
  "Mendengar",
  "Mengikuti",
]);

function classifyElement(category: string, subCategory?: string | null): "agama" | "jati_diri" | "literasi_steam" {
  const cat = `${category} ${subCategory ?? ""}`.toLowerCase();

  if (
    cat.includes("keislaman") ||
    cat.includes("islamic") ||
    cat.includes("agama") ||
    cat.includes("alquran") ||
    cat.includes("doa") ||
    cat.includes("hadis") ||
    (cat.includes("pembiasaan") && !cat.includes("sosial") && !cat.includes("adab"))
  ) {
    return "agama";
  }

  if (
    cat.includes("bahasa") ||
    cat.includes("membaca") ||
    cat.includes("berhitung") ||
    cat.includes("prakarya") ||
    cat.includes("literasi") ||
    cat.includes("steam") ||
    cat.includes("arab") ||
    cat.includes("inggris")
  ) {
    return "literasi_steam";
  }

  return "jati_diri";
}

function formatList(items: string[], max = 4): string {
  const sliced = items.slice(0, max);
  if (sliced.length === 0) return "";
  if (sliced.length === 1) return sliced[0];
  if (sliced.length === 2) return `${sliced[0]} dan ${sliced[1]}`;
  return `${sliced.slice(0, -1).join(", ")}, serta ${sliced[sliced.length - 1]}`;
}

function composeThreeParagraphs(
  name: string,
  elementLabel: string,
  highTitles: string[],
  developingTitles: string[],
  homeTipFallback: string
): string {
  const p1 =
    highTitles.length > 0
      ? `Alhamdulillah, pada semester ini ananda ${name} menunjukkan perkembangan yang sangat baik pada aspek ${elementLabel}. Ananda telah mampu mempraktikkan dengan baik indikator ${formatList(highTitles)}.`
      : `Pada semester ini ananda ${name} mulai mengenal dan mengikuti kegiatan pembelajaran pada aspek ${elementLabel} dengan pendampingan guru di kelas.`;

  const p2 =
    developingTitles.length > 0
      ? `Pada semester berikutnya, guru akan terus mendampingi dan memberikan stimulasi bertahap agar ananda ${name} semakin percaya diri dan konsisten dalam ${formatList(developingTitles)}.`
      : `Pada semester berikutnya, guru akan memberikan kegiatan pengayaan dan tantangan positif agar konsistensi serta kemandirian ananda ${name} pada aspek ${elementLabel} semakin berkembang optimal.`;

  const p3 =
    developingTitles.length > 0
      ? `Di rumah, Ayah dan Bunda dapat mendukung perkembangan ananda melalui pembiasaan sederhana setiap hari, seperti mengajak ananda berlatih ${formatList(developingTitles, 2)} dengan suasana yang hangat dan menyenangkan.`
      : `Di rumah, Ayah dan Bunda dapat terus memberikan apresiasi, keteladanan, dan ruang eksplorasi positif agar semangat belajar ananda ${name} tetap terjaga (${homeTipFallback}).`;

  return `${p1}\n\n${p2}\n\n${p3}`;
}

export function generateKurikulumMerdekaNarratives(params: {
  studentName: string;
  indicators: NarrativeIndicatorInput[];
  scores: Record<string, NarrativeScoreInput | undefined>;
}): KurikulumMerdekaNarratives {
  const name = params.studentName.trim() || "Ananda";

  const buckets: Record<
    "agama" | "jati_diri" | "literasi_steam",
    { high: string[]; developing: string[] }
  > = {
    agama: { high: [], developing: [] },
    jati_diri: { high: [], developing: [] },
    literasi_steam: { high: [], developing: [] },
  };

  for (const ind of params.indicators) {
    const score = params.scores[ind.id]?.score?.trim();
    if (!score) continue;
    const bucket = classifyElement(ind.category, ind.sub_category);
    if (HIGH_SCORES.has(score)) {
      buckets[bucket].high.push(ind.title_id);
    } else if (DEVELOPING_SCORES.has(score)) {
      buckets[bucket].developing.push(ind.title_id);
    }
  }

  return {
    agama: composeThreeParagraphs(
      name,
      "Nilai Agama dan Budi Pekerti",
      buckets.agama.high,
      buckets.agama.developing,
      "membiasakan doa harian dan adab Islami bersama keluarga"
    ),
    jati_diri: composeThreeParagraphs(
      name,
      "Jati Diri",
      buckets.jati_diri.high,
      buckets.jati_diri.developing,
      "melatih kemandirian, pengelolaan emosi, dan aktivitas fisik bersama"
    ),
    literasi_steam: composeThreeParagraphs(
      name,
      "Dasar Literasi dan STEAM",
      buckets.literasi_steam.high,
      buckets.literasi_steam.developing,
      "membacakan buku cerita dan mengajak berhitung benda di sekitar rumah"
    ),
    projek: `Pada kegiatan Projek Penguatan Profil Pelajar Pancasila (P5) semester ini, ananda ${name} berpartisipasi aktif dalam kegiatan kolaboratif di kelas. Ananda menunjukkan rasa ingin tahu, kerja sama, dan antusiasme saat mengeksplorasi tema projek bersama teman-teman.`,
  };
}

export function generateTeacherPrayersNarrative(params: {
  studentName: string;
  indicators: NarrativeIndicatorInput[];
  scores: Record<string, NarrativeScoreInput | undefined>;
}): { id: string; en: string } {
  const name = params.studentName.trim() || "Ananda";
  const highTitles: string[] = [];
  const developingTitles: string[] = [];

  for (const ind of params.indicators) {
    const score = params.scores[ind.id]?.score?.trim();
    if (!score) continue;
    if (HIGH_SCORES.has(score)) {
      highTitles.push(ind.title_id);
    } else if (DEVELOPING_SCORES.has(score)) {
      developingTitles.push(ind.title_id);
    }
  }

  const strengthPart =
    highTitles.length > 0
      ? ` yang telah menunjukkan capaian baik dalam ${formatList(highTitles, 3)}`
      : "";
  const growthPart =
    developingTitles.length > 0
      ? ` Semoga di semester mendatang ananda semakin dimudahkan dalam ${formatList(developingTitles, 3)}.`
      : " Semoga ananda terus tumbuh menjadi pribadi yang percaya diri, berakhlak mulia, dan gemar belajar.";

  const id = `Ya Allah, berkahilah tumbuh kembang ananda ${name}${strengthPart}. Jadikanlah ananda anak yang shalih/shalihah, berbakti kepada kedua orang tua, cinta Al-Qur'an, serta membawa keberkahan bagi keluarga dan sesama.${growthPart}`;

  const en = `May Allah Subhanahu wa Ta'ala bless ${name}'s growth, strengthen their noble character and love for the Qur'an, and grant them continuous curiosity, confidence, and joy in learning every day.`;

  return { id, en };
}
