-- Allow authenticated staff (admin, admin_tk, teacher) to delete assessment_indicators
GRANT DELETE ON public.assessment_indicators TO authenticated;

DROP POLICY IF EXISTS "assessment_indicators_staff_delete" ON public.assessment_indicators;
CREATE POLICY "assessment_indicators_staff_delete"
ON public.assessment_indicators
FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.role IN ('admin', 'admin_tk', 'teacher')
  )
);
