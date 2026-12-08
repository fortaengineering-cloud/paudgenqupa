export type NoteAspect =
  | "islamic"
  | "life_skill"
  | "holistic"
  | "habituation_checklist"
  | "overall";

export interface NoteIndicatorItem {
  title_id: string;
  sub_category?: string | null;
  score?: string | null;
}

export interface TahsinTahfizhContext {
  startLevel?: string;
  endLevel?: string;
  startPage?: number;
  endPage?: number;
  targetPage?: number;
  startSurahCount?: number;
  endSurahCount?: number;
  targetSurahCount?: number;
  memorizedSurahs?: string[];
}

export interface GenerateNoteInput {
  studentName: string;
  aspect: NoteAspect;
  indicators: NoteIndicatorItem[];
  tahsinTahfizh?: TahsinTahfizhContext;
}

const PROPER_NOUN_PREFIXES = [
  "Allah",
  "Nabi",
  "Muhammad",
  "Al-Qur'an",
  "Asma'ul Husna",
  "Asmaul Husna",
  "Rukun Iman",
  "Rukun Islam",
  "Islam",
  "Ramadhan",
  "Idul Fitri",
  "Idul Adha",
];

function formatIndicatorPhrase(raw: string): string {
  const cleaned = raw.trim().replace(/[.。]+$/, "");
  if (!cleaned) return "";
  for (const prefix of PROPER_NOUN_PREFIXES) {
    if (cleaned.startsWith(prefix)) {
      return cleaned;
    }
  }
  return cleaned.charAt(0).toLowerCase() + cleaned.slice(1);
}

function getCallName(fullName: string): string {
  const first = fullName.trim().split(/\s+/)[0] || "Ananda";
  if (first.toLowerCase() === "ananda") return "Ananda";
  return `Ananda ${first}`;
}

function joinList(items: string[], max = 3): string {
  const slice = items.slice(0, max).filter(Boolean);
  if (slice.length === 0) return "";
  if (slice.length === 1) return slice[0];
  if (slice.length === 2) return `${slice[0]} dan ${slice[1]}`;
  return `${slice.slice(0, -1).join(", ")}, serta ${slice[slice.length - 1]}`;
}

export function generatePedagogicalNoteDraft(input: GenerateNoteInput): string | null {
  const callName = getCallName(input.studentName);
  const scored = input.indicators.filter((i) => Boolean(i.score));
  const tt = input.tahsinTahfizh;
  const hasTahsin = Boolean(
    tt && (tt.endPage !== undefined || tt.endSurahCount !== undefined || (tt.memorizedSurahs?.length ?? 0) > 0)
  );

  if (scored.length === 0 && !(input.aspect === "islamic" && hasTahsin)) {
    return null;
  }

  if (input.aspect === "islamic") {
    const daily = scored
      .filter((i) => i.score === "daily_habit")
      .map((i) => formatIndicatorPhrase(i.title_id));
    const developing = scored
      .filter((i) => i.score === "practicing" || i.score === "imitating")
      .map((i) => formatIndicatorPhrase(i.title_id));

    const parts: string[] = [];
    if (daily.length > 0) {
      parts.push(
        `Alhamdulillah, ${callName} telah menunjukkan pembiasaan yang sangat baik dalam ${joinList(daily)}.`
      );
    } else if (developing.length > 0) {
      parts.push(
        `${callName} menunjukkan semangat belajar yang positif dalam ${joinList(developing)}.`
      );
    }

    if (daily.length > 0 && developing.length > 0) {
      parts.push(
        `Selain itu, ananda juga antusias berlatih ${joinList(developing, 2)} bersama guru dan teman-teman.`
      );
    }

    if (tt) {
      const tahsinPart =
        tt.endPage !== undefined
          ? `Pada capaian Tahsin, ananda berada di ${tt.endLevel || "Jilid"} halaman ${tt.endPage}${
              tt.targetPage ? ` (target ${tt.targetPage})` : ""
            }`
          : "";
      const surahCount = tt.memorizedSurahs?.length ?? tt.endSurahCount ?? 0;
      const tahfizhPart =
        surahCount > 0
          ? `hafalan Juz 30 telah mencapai ${surahCount} surat${
              tt.targetSurahCount && surahCount >= tt.targetSurahCount
                ? " dan melampaui target dengan sangat baik"
                : ""
            }`
          : "";
      const combined = [tahsinPart, tahfizhPart].filter(Boolean).join(", sementara ");
      if (combined) parts.push(`${combined}.`);
    }

    parts.push(
      `Mohon dukungan Ayah dan Bunda untuk terus mendampingi muraja'ah serta pembiasaan adab islami di rumah.`
    );
    return parts.join(" ");
  }

  if (input.aspect === "life_skill" || input.aspect === "holistic") {
    const selfInit = scored
      .filter((i) => i.score === "self_initiated")
      .map((i) => formatIndicatorPhrase(i.title_id));
    const trying = scored
      .filter((i) => i.score === "willing_to_try")
      .map((i) => formatIndicatorPhrase(i.title_id));
    const guidance = scored
      .filter((i) => i.score === "needs_guidance")
      .map((i) => formatIndicatorPhrase(i.title_id));

    const parts: string[] = [];
    if (selfInit.length > 0) {
      parts.push(
        `${callName} sudah mampu melakukan ${joinList(selfInit)} secara mandiri dengan penuh percaya diri.`
      );
    }
    if (trying.length > 0) {
      parts.push(
        `Ananda juga berani dan antusias mencoba ${joinList(trying, 2)} dengan sedikit arahan guru.`
      );
    }
    if (guidance.length > 0) {
      parts.push(
        `Untuk ${joinList(guidance, 2)}, ananda terus kami dampingi secara bertahap agar semakin terampil dan nyaman.`
      );
    }
    if (parts.length === 0) {
      parts.push(`${callName} mengikuti kegiatan dengan baik dan terus bertumbuh sesuai tahap perkembangannya.`);
    }
    return parts.join(" ");
  }

  if (input.aspect === "habituation_checklist") {
    const bsb = scored
      .filter((i) => i.score === "BSB")
      .map((i) => formatIndicatorPhrase(i.title_id));
    const bsh = scored
      .filter((i) => i.score === "BSH")
      .map((i) => formatIndicatorPhrase(i.title_id));
    const followUp = scored
      .filter((i) => i.score === "MB" || i.score === "BB")
      .map((i) => formatIndicatorPhrase(i.title_id));

    const parts: string[] = [];
    if (bsb.length > 0) {
      parts.push(
        `${callName} berkembang sangat baik dalam ${joinList(bsb)}.`
      );
    } else if (bsh.length > 0) {
      parts.push(
        `${callName} berkembang sesuai harapan dalam ${joinList(bsh)}.`
      );
    }
    if (followUp.length > 0) {
      parts.push(
        `Tindak lanjut ke depan adalah memberikan stimulasi rutin dan pendampingan lembut pada ${joinList(followUp, 2)} baik di sekolah maupun di rumah.`
      );
    } else {
      parts.push(
        `Pertahankan pembiasaan positif ini melalui rutinitas harian yang konsisten di rumah.`
      );
    }
    return parts.join(" ");
  }

  // overall
  const strong = scored
    .filter((i) =>
      ["daily_habit", "self_initiated", "BSB", "BSH"].includes(i.score ?? "")
    )
    .map((i) => formatIndicatorPhrase(i.title_id));
  const growing = scored
    .filter((i) =>
      ["practicing", "imitating", "willing_to_try", "MB"].includes(i.score ?? "")
    )
    .map((i) => formatIndicatorPhrase(i.title_id));

  const parts: string[] = [];
  if (strong.length > 0) {
    parts.push(
      `Selama semester ini, ${callName} menunjukkan perkembangan yang membanggakan, terutama dalam ${joinList(strong)}.`
    );
  }
  if (growing.length > 0) {
    parts.push(
      `Ananda juga menunjukkan kemajuan positif dan kemauan belajar yang baik pada ${joinList(growing, 2)}.`
    );
  }
  parts.push(
    `Semoga semangat belajar dan akhlak mulia ${callName} terus bertumbuh dengan sinergi baik antara sekolah dan keluarga.`
  );
  return parts.join(" ");
}

export interface GenerateTahsinNoteInput {
  studentName: string;
  startLevel: string;
  endLevel: string;
  targetLevel?: string;
  startPage: number;
  currentPage: number;
  targetPage: number;
}

export function generateTahsinNoteDraft(input: GenerateTahsinNoteInput): string | null {
  const callName = getCallName(input.studentName);
  const { startLevel, endLevel, startPage, currentPage, targetPage } = input;
  if (!endLevel && !currentPage) return null;

  if (startLevel && endLevel && startLevel !== endLevel) {
    return `Alhamdulillah, ${callName} berhasil naik dari ${startLevel} ke ${endLevel} halaman ${currentPage} dengan pelafalan makhraj yang semakin jelas dan bacaan yang lancar.`;
  }

  if (targetPage > 0 && currentPage >= targetPage) {
    return `Alhamdulillah, ${callName} telah mencapai target pada ${endLevel} halaman ${currentPage} (target ${targetPage}) dengan ketepatan makhraj yang baik dan semangat belajar yang konsisten.`;
  }

  return `${callName} menunjukkan perkembangan yang baik dari halaman ${startPage} ke ${currentPage} pada ${endLevel}. Terus semangat muraja'ah agar makhraj dan kelancaran membaca semakin mantap.`;
}
