-- Fix is_parent_of() so it uses the same guardian/profile lookup as is_guardian_of()
-- Previously, parents linked via guardians.profile_id -> profiles.user_id could see their child
-- in students (which uses is_guardian_of), but all child progress/report tables returned empty
-- because is_parent_of() returned false.

CREATE OR REPLACE FUNCTION public.is_parent_of(p_student_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_guardian_of(p_student_id);
$$;

GRANT EXECUTE ON FUNCTION public.is_parent_of(uuid) TO authenticated;

-- Ensure parents can read anthropometry & portfolios of their linked children
DROP POLICY IF EXISTS "Parent read own anthropometry" ON public.student_anthropometry;
CREATE POLICY "Parent read own anthropometry"
  ON public.student_anthropometry
  FOR SELECT
  TO authenticated
  USING (public.is_guardian_of(student_id));

DROP POLICY IF EXISTS "Parent read own portfolios" ON public.student_portfolios;
CREATE POLICY "Parent read own portfolios"
  ON public.student_portfolios
  FOR SELECT
  TO authenticated
  USING (public.is_guardian_of(student_id));
