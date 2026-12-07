import { useState } from "react";

const TERM_KEY = "teacher_selected_term_id";
const CLASS_KEY = "teacher_selected_class_id";
const STUDENT_KEY = "teacher_selected_student_id";

export function useTeacherSelection(defaultClassId = "all") {
  const [selectedTermId, setSelectedTermIdState] = useState<string>(
    () => localStorage.getItem(TERM_KEY) || ""
  );
  const [selectedClassId, setSelectedClassIdState] = useState<string>(
    () => localStorage.getItem(CLASS_KEY) || defaultClassId
  );
  const [selectedStudentId, setSelectedStudentIdState] = useState<string>(
    () => localStorage.getItem(STUDENT_KEY) || ""
  );

  const setSelectedTermId = (val: string) => {
    setSelectedTermIdState(val);
    if (val) localStorage.setItem(TERM_KEY, val);
  };

  const setSelectedClassId = (val: string) => {
    setSelectedClassIdState(val);
    if (val) localStorage.setItem(CLASS_KEY, val);
  };

  const setSelectedStudentId = (val: string) => {
    setSelectedStudentIdState(val);
    if (val) localStorage.setItem(STUDENT_KEY, val);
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
