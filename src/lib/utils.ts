import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Replace abbreviated "SAW" / "S.A.W." with the Arabic ligature ﷺ (\uFDFA).
 * Case-sensitive for "SAW" so lowercase English "saw" is never altered.
 */
export function formatSalawat(text: string | null | undefined): string {
  if (!text) return "";
  return text
    .replace(/\bS\.A\.W\.?/g, "\uFDFA")
    .replace(/\bSAW\b/g, "\uFDFA");
}

export function formatGenderFull(gender: string | null | undefined): string {
  if (!gender) return "—";
  const g = gender.trim().toLowerCase();
  if (g === "l" || g === "male" || g === "laki-laki") return "Laki-Laki";
  if (g === "p" || g === "female" || g === "perempuan") return "Perempuan";
  return gender;
}
