import { useState } from "react";

const TERM_KEY = "teacher_selected_term_id";
const CLASS_KEY = "teacher_selected_class_id";
const STUDENT_KEY = "teacher_selected_student_id";

function safeGet(key: string, fallback = ""): string {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

function safeSet(key: string, val: string) {
  try {
    if (val) localStorage.setItem(key, val);
  } catch {
    // Ignore storage errors in restricted WebViews
  }
}

export function useTeacherSelection(defaultClassId = "all") {
  const [selectedTermId, setSelectedTermIdState] = useState<string>(() =>
    safeGet(TERM_KEY)
  );
  const [selectedClassId, setSelectedClassIdState] = useState<string>(() =>
    safeGet(CLASS_KEY, defaultClassId)
  );
  const [selectedStudentId, setSelectedStudentIdState] = useState<string>(() =>
    safeGet(STUDENT_KEY)
  );

  const setSelectedTermId = (val: string) => {
    setSelectedTermIdState(val);
    safeSet(TERM_KEY, val);
  };

  const setSelectedClassId = (val: string) => {
    setSelectedClassIdState(val);
    safeSet(CLASS_KEY, val);
  };

  const setSelectedStudentId = (val: string) => {
    setSelectedStudentIdState(val);
    safeSet(STUDENT_KEY, val);
  };

  return {
    selectedTermId,
    setSelectedTermId,
    selectedClassId,
    setSelectedClassId,
    selectedStudentId,
    setSelectedStudentId,
  };
}
