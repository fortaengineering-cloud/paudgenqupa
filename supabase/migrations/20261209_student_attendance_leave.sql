-- Extend public.student_attendance for Parent Leave/Sick submissions, Teacher/WA input, and Auto-Absent
ALTER TABLE public.student_attendance
  ADD COLUMN IF NOT EXISTS source text DEFAULT 'qr',
  ADD COLUMN IF NOT EXISTS submitted_by uuid,
  ADD COLUMN IF NOT EXISTS acknowledged_by uuid,
  ADD COLUMN IF NOT EXISTS acknowledged_at timestamptz;

UPDATE public.student_attendance
SET source = CASE
  WHEN scan_method = 'auto_close' THEN 'auto_absent'
  WHEN scan_method = 'manual' THEN 'teacher_manual'
  ELSE 'qr'
END
WHERE source IS NULL;

-- RPC to finalize daily absent ('A') students at end of weekday
CREATE OR REPLACE FUNCTION public.finalize_daily_absent_students(
  p_date date DEFAULT (now() AT TIME ZONE 'Asia/Jakarta')::date
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_inserted integer := 0;
  v_term_id uuid;
BEGIN
  -- Skip weekends (Saturday = 6, Sunday = 7)
  IF EXTRACT(ISODOW FROM p_date) IN (6, 7) THEN
    RETURN 0;
  END IF;

  SELECT id INTO v_term_id
  FROM public.report_terms
  ORDER BY created_at DESC
  LIMIT 1;

  WITH ins AS (
    INSERT INTO public.student_attendance (
      student_id,
      term_id,
      attendance_date,
      status,
      scan_method,
      source,
      notes,
      updated_at
    )
    SELECT
      s.id,
      v_term_id,
      p_date,
      'A',
      'auto_close',
      'auto_absent',
      'Tidak ada keterangan hingga batas akhir hari',
      now()
    FROM public.students s
    WHERE s.status = 'active'
      AND NOT EXISTS (
        SELECT 1
        FROM public.student_attendance sa
        WHERE sa.student_id = s.id
          AND sa.attendance_date = p_date
      )
    ON CONFLICT (student_id, attendance_date) DO NOTHING
    RETURNING 1
  )
  SELECT COUNT(*) INTO v_inserted FROM ins;

  RETURN v_inserted;
END;
$$;

GRANT EXECUTE ON FUNCTION public.finalize_daily_absent_students(date) TO authenticated;

-- RLS Policies for public.student_attendance
ALTER TABLE public.student_attendance ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "student_attendance_staff_all" ON public.student_attendance;
CREATE POLICY "student_attendance_staff_all"
ON public.student_attendance
FOR ALL
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.role IN ('admin', 'admin_tk', 'teacher')
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.role IN ('admin', 'admin_tk', 'teacher')
  )
);

DROP POLICY IF EXISTS "student_attendance_parent_select" ON public.student_attendance;
CREATE POLICY "student_attendance_parent_select"
ON public.student_attendance
FOR SELECT
TO authenticated
USING (public.is_guardian_of(student_id));

DROP POLICY IF EXISTS "student_attendance_parent_insert" ON public.student_attendance;
CREATE POLICY "student_attendance_parent_insert"
ON public.student_attendance
FOR INSERT
TO authenticated
WITH CHECK (
  status IN ('S', 'I')
  AND source = 'parent_app'
  AND public.is_guardian_of(student_id)
);

DROP POLICY IF EXISTS "student_attendance_parent_update" ON public.student_attendance;
CREATE POLICY "student_attendance_parent_update"
ON public.student_attendance
FOR UPDATE
TO authenticated
USING (
  status <> 'H'
  AND public.is_guardian_of(student_id)
)
WITH CHECK (
  status IN ('S', 'I')
  AND source = 'parent_app'
  AND public.is_guardian_of(student_id)
);

-- Optional pg_cron schedule (uncomment if pg_cron extension is enabled on Supabase):
-- SELECT cron.schedule(
--   'finalize-daily-absent-17wib',
--   '0 10 * * 1-5',
--   $$SELECT public.finalize_daily_absent_students((now() AT TIME ZONE 'Asia/Jakarta')::date);$$
-- );
