import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import type { Student } from "@/types/database";

const STORAGE_KEY = "tunas_selected_child_id";

export function useParentChildren() {
  const { user, profile, isAdminUser } = useAuth();
  const [selectedChildId, setSelectedChildIdState] = useState<string>(
    () => localStorage.getItem(STORAGE_KEY) || ""
  );

  const setSelectedChildId = (id: string) => {
    setSelectedChildIdState(id);
    localStorage.setItem(STORAGE_KEY, id);
  };

  const { data: children = [], isLoading } = useQuery({
    queryKey: ["parent-linked-children", user?.id, profile?.id, isAdminUser],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      // 1. Find guardians belonging to this user/profile
      let guardianQuery = supabase.from("guardians").select("id");
      if (profile?.id) {
        guardianQuery = guardianQuery.or(
          `user_id.eq.${user!.id},profile_id.eq.${profile.id}`
        );
      } else {
        guardianQuery = guardianQuery.eq("user_id", user!.id);
      }

      const { data: guardianRows } = await guardianQuery;
      const guardianIds = (guardianRows ?? []).map((g) => g.id);

      if (guardianIds.length > 0) {
        const { data: links } = await supabase
          .from("student_guardians")
          .select("student:students(*)")
          .in("guardian_id", guardianIds);

        const linkedStudents = (links ?? [])
          .map((l) => (l as unknown as { student: Student | null }).student)
          .filter((s): s is Student => Boolean(s));

        if (linkedStudents.length > 0) {
          return linkedStudents;
        }
      }

      // Admin preview fallback when admin has no direct guardian links
      if (isAdminUser) {
        const { data: allStudents } = await supabase
          .from("students")
          .select("*")
          .eq("status", "active")
          .order("full_name", { ascending: true })
          .limit(20);
        return (allStudents ?? []) as Student[];
      }

      return [] as Student[];
    },
  });

  useEffect(() => {
    if (children.length > 0) {
      const exists = children.some((c) => c.id === selectedChildId);
      if (!exists) {
        setSelectedChildId(children[0].id);
      }
    }
  }, [children, selectedChildId]);

  const selectedChild =
    children.find((c) => c.id === selectedChildId) ?? children[0] ?? null;

  return {
    children,
    selectedChild,
    selectedChildId: selectedChild?.id ?? "",
    setSelectedChildId,
    isLoading,
  };
}
