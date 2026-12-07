import { useAuth } from "@/hooks/useAuth";
import type { SchoolClass, Student } from "@/types/database";

interface EnrollmentLite {
  student_id: string;
  class_id: string;
}

export function useTeacherScope() {
  const { user, profile, isAdminUser, isTeacherUser } = useAuth();

  const isRestrictedTeacher = isTeacherUser && !isAdminUser;

  const matchesTeacherClass = (cls: SchoolClass): boolean => {
    if (!isRestrictedTeacher) return true;

    const teacherName = (profile?.name || "").toLowerCase().trim();
    const homeroom = (cls.homeroom_teacher || "").toLowerCase().trim();
    if (teacherName && homeroom && homeroom === teacherName) {
      return true;
    }

    const email = (user?.email || "").toLowerCase();
    const clsName = (cls.name || "").toLowerCase();
    const clsLevel = (cls.level || "").toLowerCase();

    const isTkA =
      email.includes("tka") ||
      teacherName.includes("tk a") ||
      teacherName.includes("kelas a");
    const isTkB =
      email.includes("tkb") ||
      teacherName.includes("tk b") ||
      teacherName.includes("kelas b");

    if (isTkA) {
      return (
        clsLevel === "tk a" ||
        clsLevel === "tka" ||
        clsName.includes("tk a") ||
        clsName.includes("kelas a")
      );
    }

    if (isTkB) {
      return (
        clsLevel === "tk b" ||
        clsLevel === "tkb" ||
        clsName.includes("tk b") ||
        clsName.includes("kelas b")
      );
    }

    return false;
  };

  const filterClasses = (classes: SchoolClass[]): SchoolClass[] => {
    if (!isRestrictedTeacher) return classes;
    const matched = classes.filter(matchesTeacherClass);
    return matched.length > 0 ? matched : classes;
  };

  const filterStudents = (
    students: Student[],
    enrollments: EnrollmentLite[],
    allowedClasses: SchoolClass[]
  ): Student[] => {
    if (!isRestrictedTeacher || allowedClasses.length === 0 || enrollments.length === 0) {
      return students;
    }
    const allowedClassIds = new Set(allowedClasses.map((c) => c.id));
    const allowedStudentIds = new Set(
      enrollments
        .filter((e) => allowedClassIds.has(e.class_id))
        .map((e) => e.student_id)
    );
    const filtered = students.filter((s) => allowedStudentIds.has(s.id));
    return filtered.length > 0 ? filtered : students;
  };

  return {
    isRestrictedTeacher,
    filterClasses,
    filterStudents,
  };
}
