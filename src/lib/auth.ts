import { supabase } from "@/integrations/supabase/client";
import type { AppRole } from "@/types/database";

/**
 * Normalize Indonesian WhatsApp / phone numbers to 08xxxxxxxx format.
 */
export function normalizePhoneNumber(phone: string): string {
  let cleaned = phone.replace(/\D/g, "");
  if (cleaned.startsWith("62")) {
    cleaned = "0" + cleaned.slice(2);
  } else if (cleaned.startsWith("8")) {
    cleaned = "0" + cleaned;
  }
  return cleaned;
}

/**
 * Map parent phone number to internal Supabase Auth email:
 * ${phone}@paud.genqupa.co.id
 */
export function parentPhoneToEmail(phone: string): string {
  const normalized = normalizePhoneNumber(phone);
  return `${normalized}@paud.genqupa.co.id`;
}

const VALID_ROLES: AppRole[] = [
  "admin",
  "admin_tk",
  "admin_ppdb",
  "teacher",
  "parent",
];

export async function fetchUserRoles(userId: string): Promise<AppRole[]> {
  const { data, error } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId);

  if (error || !data) return [];
  return data
    .map((row) => row.role as AppRole)
    .filter((r): r is AppRole => VALID_ROLES.includes(r));
}

export function resolvePrimaryRole(roles: AppRole[]): AppRole | null {
  if (roles.includes("admin")) return "admin";
  if (roles.includes("admin_tk")) return "admin_tk";
  if (roles.includes("teacher")) return "teacher";
  if (roles.includes("parent")) return "parent";
  if (roles.includes("admin_ppdb")) return "admin_ppdb";
  return null;
}

export function getDefaultRouteForRole(role: AppRole | null): string {
  switch (role) {
    case "admin":
    case "admin_tk":
      return "/admin/dashboard";
    case "teacher":
      return "/guru/dashboard";
    case "parent":
      return "/orang-tua/beranda";
    case "admin_ppdb":
      return "/ppdb-admin";
    default:
      return "/login";
  }
}

export async function loginParentWithPhone(phone: string, password: string) {
  const normalized = normalizePhoneNumber(phone);
  if (!/^08\d{7,14}$/.test(normalized)) {
    throw new Error("Nomor WhatsApp/HP tidak valid. Gunakan format 08xx / Invalid phone format.");
  }

  const email = parentPhoneToEmail(normalized);
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) throw error;
  return data;
}

export async function loginStaffWithEmail(email: string, password: string) {
  const raw = email.trim().toLowerCase();
  const normalizedEmail = raw.includes("@") ? raw : `${raw}@tunas.genqupa.com`;
  const { data, error } = await supabase.auth.signInWithPassword({
    email: normalizedEmail,
    password,
  });

  if (error) throw error;
  return data;
}

export async function registerParent(name: string, phone: string, password: string) {
  const normalized = normalizePhoneNumber(phone);
  const email = parentPhoneToEmail(normalized);

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        name,
        phone: normalized,
      },
      emailRedirectTo: window.location.origin,
    },
  });

  if (error) throw error;
  return data;
}

export async function logout() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function isAdmin(userId: string): Promise<boolean> {
  const roles = await fetchUserRoles(userId);
  return roles.includes("admin") || roles.includes("admin_tk");
}

export async function loginAdmin(email: string, password: string) {
  return loginStaffWithEmail(email, password);
}

export async function resetParentPasswordToDefault(targetUserId: string) {
  const { error } = await supabase.rpc("admin_reset_parent_password", {
    target_user_id: targetUserId,
  });
  if (error) throw error;
}
