export type AppRole = "admin" | "admin_tk" | "admin_ppdb" | "teacher" | "parent";

export type StudentStatus = "active" | "inactive" | "graduated" | "transferred";
export type GuardianRelation = "father" | "mother" | "other";
export type AssessmentCategory =
  | "habituation_checklist"
  | "islamic"
  | "life_skill"
  | "holistic";

export type AssessmentScale = "BB" | "MB" | "BSH" | "BSB";
export type IslamicStage = "listening" | "imitating" | "practicing" | "daily_habit";
export type MasteryStage = "needs_guidance" | "willing_to_try" | "self_initiated";
export type GroomingStatus = "well_maintained" | "fair" | "needs_attention";
export type ReportStatus = "draft" | "published" | "archived";

export interface MultipleIntelligencesScores {
  linguistic: number;
  logical_mathematical: number;
  visual_spatial: number;
  kinesthetic: number;
  musical?: number;
  interpersonal: number;
  intrapersonal: number;
  naturalist: number;
}

export interface GroomingRecord {
  hair: GroomingStatus;
  ears: GroomingStatus;
  nails: GroomingStatus;
  teeth: GroomingStatus;
}

export interface Profile {
  id: string;
  user_id: string;
  name: string;
  phone: string;
  address: string | null;
  role: string | null;
  created_at: string;
  updated_at: string;
}

export interface UserRoleRow {
  id: string;
  user_id: string;
  role: AppRole;
  created_at: string;
}

export interface Student {
  id: string;
  nis: string;
  full_name: string;
  nickname: string | null;
  gender: string;
  birth_place: string | null;
  birth_date: string | null;
  address: string | null;
  photo_url: string | null;
  status: StudentStatus;
  registration_id: string | null;
  entry_year_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface Guardian {
  id: string;
  user_id: string | null;
  profile_id: string | null;
  full_name: string;
  relation: GuardianRelation;
  phone: string | null;
  occupation: string | null;
  address: string | null;
  created_at: string;
  updated_at: string;
}

export interface StudentGuardian {
  id: string;
  student_id: string;
  guardian_id: string;
  is_primary: boolean;
  created_at: string;
  student?: Student;
  guardian?: Guardian;
}

export interface AcademicYear {
  id: string;
  name: string;
  start_date: string | null;
  end_date: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface SchoolClass {
  id: string;
  name: string;
  level: string | null;
  academic_year_id: string | null;
  homeroom_teacher: string | null;
  homeroom_teacher_id?: string | null;
  capacity: number | null;
  created_at: string;
  updated_at: string;
  academic_year?: AcademicYear | null;
}

export interface Enrollment {
  id: string;
  student_id: string;
  class_id: string;
  academic_year_id: string | null;
  status: string;
  created_at: string;
  updated_at: string;
  student?: Student;
  class?: SchoolClass;
}

export interface ReportTerm {
  id: string;
  academic_year_id: string | null;
  title: string;
  semester: number | null;
  is_published: boolean | null;
  published_at: string | null;
  created_at: string | null;
  academic_year?: AcademicYear | null;
}

export interface AssessmentIndicator {
  id: string;
  code: string | null;
  category: AssessmentCategory;
  sub_category: string | null;
  title_id: string;
  title_en: string;
  description_id: string | null;
  description_en: string | null;
  age_group: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface StudentReport {
  id: string;
  student_id: string | null;
  class_id: string | null;
  term_id: string | null;
  status: string | null;
  attendance_present: number | null;
  attendance_sick: number | null;
  attendance_excused: number | null;
  attendance_absent: number | null;
  grooming_status: GroomingRecord | Record<string, unknown> | null;
  health_notes: string | null;
  islamic_notes: string | null;
  multiple_intelligences: MultipleIntelligencesScores | Record<string, unknown> | null;
  teacher_prayers: string | null;
  parent_feedback: string | null;
  parent_signed_at: string | null;
  updated_at: string | null;
  student?: Student;
  class?: SchoolClass | null;
  report_term?: ReportTerm | null;
}

export interface StudentReportScore {
  id: string;
  report_id: string | null;
  indicator_id: string | null;
  score_value: string;
  teacher_note: string | null;
  indicator?: AssessmentIndicator;
}

export interface StudentAnthropometry {
  id: string;
  student_id: string | null;
  term_id: string | null;
  measured_at: string;
  height_cm: number | null;
  weight_kg: number | null;
  head_circumference_cm: number | null;
  extra_metrics: Record<string, unknown> | null;
  notes: string | null;
}

export interface StudentPortfolio {
  id: string;
  student_id: string | null;
  term_id: string | null;
  photo_path: string;
  title: string;
  aspect_tag: string | null;
  activity_date: string | null;
  description: string | null;
  include_in_report: boolean | null;
  created_at: string | null;
}

export interface StudentChecklistSession {
  id: string;
  student_id: string | null;
  teacher_id: string | null;
  term_id: string | null;
  assessment_date: string;
  follow_up_notes: string | null;
  include_in_report: boolean | null;
  created_at: string | null;
  student?: Student;
  items?: StudentChecklistItem[];
}

export interface StudentChecklistItem {
  id: string;
  session_id: string | null;
  indicator_id: string | null;
  score: string;
  note: string | null;
  indicator?: AssessmentIndicator;
}

export const ASSESSMENT_CATEGORY_META: Record<
  AssessmentCategory,
  { id: string; en: string; descriptionId: string; descriptionEn: string }
> = {
  habituation_checklist: {
    id: "Ceklis Pembiasaan Harian",
    en: "Daily Habituation Checklist",
    descriptionId: "Indikator pembiasaan harian & kemandirian anak",
    descriptionEn: "Daily habituation & independence indicators",
  },
  islamic: {
    id: "Pencapaian Pembelajaran Keislaman",
    en: "Islamic Learning Achievements",
    descriptionId: "Akidah, hadits, doa, adab, fikih, literasi Arab/Inggris, tilawah & tahfizh",
    descriptionEn: "Faith, hadith, prayers, manners, fiqh, Arabic/English literacy, tilawah & tahfizh",
  },
  life_skill: {
    id: "Praktik Life Skill",
    en: "Practical Life Skills",
    descriptionId: "Kemandirian diri, kepedulian lingkungan, dan tata tertib",
    descriptionEn: "Self-care, care for environment, grace & courtesy",
  },
  holistic: {
    id: "Aspek Holistik & Kecerdasan Majemuk",
    en: "Holistic & Multiple Intelligences",
    descriptionId: "Sensorial, bahasa, membaca, berhitung, dan prakarya",
    descriptionEn: "Sensorial, language, reading, numeracy & arts/crafts",
  },
};

export const ASSESSMENT_SCALE_META: Record<
  AssessmentScale,
  {
    code: AssessmentScale;
    id: string;
    en: string;
    numeric: number;
    badgeClass: string;
    activeClass: string;
  }
> = {
  BB: {
    code: "BB",
    id: "Belum Berkembang",
    en: "Not Yet Developing",
    numeric: 1,
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
    activeClass: "bg-slate-700 text-white border-slate-700 shadow-sm",
  },
  MB: {
    code: "MB",
    id: "Mulai Berkembang",
    en: "Starting to Develop",
    numeric: 2,
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    activeClass: "bg-amber-500 text-white border-amber-500 shadow-sm",
  },
  BSH: {
    code: "BSH",
    id: "Berkembang Sesuai Harapan",
    en: "Developing as Expected",
    numeric: 3,
    badgeClass: "bg-teal-50 text-teal-700 border-teal-200",
    activeClass: "bg-teal-600 text-white border-teal-600 shadow-sm",
  },
  BSB: {
    code: "BSB",
    id: "Berkembang Sangat Baik",
    en: "Developing Very Well",
    numeric: 4,
    badgeClass: "bg-cyan-50 text-cyan-800 border-cyan-300",
    activeClass: "bg-teal-800 text-white border-teal-800 shadow-sm",
  },
};

export const ISLAMIC_STAGE_META: Record<
  IslamicStage,
  { code: IslamicStage; id: string; en: string; activeClass: string }
> = {
  listening: {
    code: "listening",
    id: "Mendengar / Menyimak",
    en: "Listening",
    activeClass: "bg-slate-700 text-white border-slate-700",
  },
  imitating: {
    code: "imitating",
    id: "Mengikuti",
    en: "Imitating",
    activeClass: "bg-amber-500 text-white border-amber-500",
  },
  practicing: {
    code: "practicing",
    id: "Mencoba",
    en: "Practicing",
    activeClass: "bg-teal-600 text-white border-teal-600",
  },
  daily_habit: {
    code: "daily_habit",
    id: "Praktik Keseharian",
    en: "Daily Habit",
    activeClass: "bg-teal-800 text-white border-teal-800",
  },
};

export const MASTERY_STAGE_META: Record<
  MasteryStage,
  { code: MasteryStage; id: string; en: string; activeClass: string }
> = {
  needs_guidance: {
    code: "needs_guidance",
    id: "Perlu Bimbingan",
    en: "Needs Guidance",
    activeClass: "bg-amber-500 text-white border-amber-500",
  },
  willing_to_try: {
    code: "willing_to_try",
    id: "Mau Mencoba",
    en: "Willing to Try",
    activeClass: "bg-teal-600 text-white border-teal-600",
  },
  self_initiated: {
    code: "self_initiated",
    id: "Inisiatif Sendiri",
    en: "Self-Initiated",
    activeClass: "bg-teal-800 text-white border-teal-800",
  },
};

export const GROOMING_STATUS_META: Record<
  GroomingStatus,
  { code: GroomingStatus; id: string; en: string; badgeClass: string; activeClass: string }
> = {
  well_maintained: {
    code: "well_maintained",
    id: "Sangat Terawat",
    en: "Well-Maintained",
    badgeClass: "bg-teal-50 text-teal-800 border-teal-200",
    activeClass: "bg-teal-600 text-white border-teal-600",
  },
  fair: {
    code: "fair",
    id: "Cukup",
    en: "Fair",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    activeClass: "bg-amber-500 text-white border-amber-500",
  },
  needs_attention: {
    code: "needs_attention",
    id: "Perlu Perhatian",
    en: "Needs Attention",
    badgeClass: "bg-rose-50 text-rose-800 border-rose-200",
    activeClass: "bg-rose-600 text-white border-rose-600",
  },
};

export const MULTIPLE_INTELLIGENCES_META: Array<{
  key: keyof MultipleIntelligencesScores;
  id: string;
  en: string;
  desc: string;
}> = [
  {
    key: "linguistic",
    id: "Linguistik",
    en: "Linguistic",
    desc: "Cerdas Bahasa: Kemampuan menyimak, bercerita, bertanya, serta mengenal huruf, membaca, menulis, dan kosakata (Indonesia, Arab, Inggris).",
  },
  {
    key: "logical_mathematical",
    id: "Logika-Matematika",
    en: "Logical-Math",
    desc: "Cerdas Berpikir: Kemampuan mengenal angka, pola, ukuran, mengelompokkan benda, serta memahami sebab-akibat sederhana.",
  },
  {
    key: "visual_spatial",
    id: "Visual-Spasial",
    en: "Visual-Spatial",
    desc: "Cerdas Gambar & Ruang: Kemampuan membayangkan bentuk, memadukan warna, menyusun balok/lego, serta berkarya melalui gambar dan prakarya.",
  },
  {
    key: "kinesthetic",
    id: "Kinestetik",
    en: "Kinesthetic",
    desc: "Cerdas Gerak: Kemampuan mengoordinasikan gerakan tubuh, keseimbangan, kelincahan fisik, dan keterampilan tangan saat beraktivitas.",
  },
  {
    key: "musical",
    id: "Auditori & Ritme",
    en: "Auditory & Rhythmic",
    desc: "Cerdas Auditori & Ritme: Kemampuan melantunkan syair/bait bernada semangat, membedakan tinggi-rendah suara, dan mengikuti pola ketukan.",
  },
  {
    key: "interpersonal",
    id: "Interpersonal",
    en: "Interpersonal",
    desc: "Cerdas Bergaul: Kemampuan berinteraksi dengan ramah, mengucap salam, berbagi, bekerja sama, dan beradab baik kepada guru serta teman.",
  },
  {
    key: "intrapersonal",
    id: "Intrapersonal",
    en: "Intrapersonal",
    desc: "Cerdas Mandiri & Emosi: Kemampuan mengenali perasaan sendiri (senang/sedih/marah), berani mencoba mandiri, disiplin, dan bersikap tenang.",
  },
  {
    key: "naturalist",
    id: "Naturalis",
    en: "Naturalist",
    desc: "Cerdas Alam: Kepekaan mengamati lingkungan sekitar, menyukai eksplorasi bahan alam, serta mengenal ciptaan Allah di alam semesta.",
  },
];
