-- Allow parents to read their child's report & scores (and submit feedback)
-- whenever EITHER the individual report is 'published' OR its report_term has is_published = true (Bagi Rapor)

DROP POLICY IF EXISTS "Parent read published reports" ON public.student_reports;
CREATE POLICY "Parent read published reports"
  ON public.student_reports
  FOR SELECT
  TO authenticated
  USING (
    public.is_parent_of(student_id)
    AND (
      (status)::text = 'published'
      OR EXISTS (
        SELECT 1
        FROM public.report_terms rt
        WHERE rt.id = student_reports.term_id
          AND rt.is_published = true
      )
    )
  );

DROP POLICY IF EXISTS "Parent update own feedback" ON public.student_reports;
CREATE POLICY "Parent update own feedback"
  ON public.student_reports
  FOR UPDATE
  TO authenticated
  USING (
    public.is_parent_of(student_id)
    AND (
      (status)::text = 'published'
      OR EXISTS (
        SELECT 1
        FROM public.report_terms rt
        WHERE rt.id = student_reports.term_id
          AND rt.is_published = true
      )
    )
  )
  WITH CHECK (
    public.is_parent_of(student_id)
    AND (
      (status)::text = 'published'
      OR EXISTS (
        SELECT 1
        FROM public.report_terms rt
        WHERE rt.id = student_reports.term_id
          AND rt.is_published = true
      )
    )
  );

DROP POLICY IF EXISTS "Parent read published report_scores" ON public.student_report_scores;
CREATE POLICY "Parent read published report_scores"
  ON public.student_report_scores
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.student_reports sr
      WHERE sr.id = student_report_scores.report_id
        AND public.is_parent_of(sr.student_id)
        AND (
          (sr.status)::text = 'published'
          OR EXISTS (
            SELECT 1
            FROM public.report_terms rt
            WHERE rt.id = sr.term_id
              AND rt.is_published = true
          )
        )
    )
  );
