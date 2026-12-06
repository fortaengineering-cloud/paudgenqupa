ALTER TABLE public.assessment_indicators ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON public.assessment_indicators TO authenticated;
REVOKE DELETE ON public.assessment_indicators FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS "assessment_indicators_staff_select" ON public.assessment_indicators;
CREATE POLICY "assessment_indicators_staff_select"
ON public.assessment_indicators
FOR SELECT
TO authenticated
USING (
  public.has_role(auth.uid(), 'teacher')
  OR public.has_role(auth.uid(), 'admin')
  OR public.has_role(auth.uid(), 'admin_tk')
  OR public.has_role(auth.uid(), 'parent')
);

DROP POLICY IF EXISTS "assessment_indicators_staff_insert" ON public.assessment_indicators;
CREATE POLICY "assessment_indicators_staff_insert"
ON public.assessment_indicators
FOR INSERT
TO authenticated
WITH CHECK (
  public.has_role(auth.uid(), 'teacher')
  OR public.has_role(auth.uid(), 'admin')
  OR public.has_role(auth.uid(), 'admin_tk')
);

DROP POLICY IF EXISTS "assessment_indicators_staff_update" ON public.assessment_indicators;
CREATE POLICY "assessment_indicators_staff_update"
ON public.assessment_indicators
FOR UPDATE
TO authenticated
USING (
  public.has_role(auth.uid(), 'teacher')
  OR public.has_role(auth.uid(), 'admin')
  OR public.has_role(auth.uid(), 'admin_tk')
)
WITH CHECK (
  public.has_role(auth.uid(), 'teacher')
  OR public.has_role(auth.uid(), 'admin')
  OR public.has_role(auth.uid(), 'admin_tk')
);
