-- Add life_skill_notes and holistic_notes columns to public.student_reports
ALTER TABLE public.student_reports
  ADD COLUMN IF NOT EXISTS life_skill_notes text,
  ADD COLUMN IF NOT EXISTS holistic_notes text;
