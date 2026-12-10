-- Restore active enrollment for active students who currently have no active enrollment
-- (caused by editing student biodata hitting UNIQUE(student_id, class_id, academic_year_id) on re-insert)

WITH missing_active AS (
  SELECT s.id AS student_id
  FROM public.students s
  WHERE s.status = 'active'
    AND NOT EXISTS (
      SELECT 1
      FROM public.enrollments e
      WHERE e.student_id = s.id
        AND e.status = 'active'
    )
),
latest_enrollment AS (
  SELECT DISTINCT ON (e.student_id) e.id
  FROM public.enrollments e
  JOIN missing_active m ON m.student_id = e.student_id
  ORDER BY e.student_id, e.updated_at DESC, e.created_at DESC
)
UPDATE public.enrollments e
SET status = 'active',
    updated_at = now()
FROM latest_enrollment le
WHERE e.id = le.id;
