-- Fix 42501: permission denied for function is_guardian_of
-- Restore EXECUTE grants on RLS helper functions for authenticated users
GRANT EXECUTE ON FUNCTION public.is_guardian_of(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.owns_parent_ref(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin_tk() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_staff() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_parent_of(uuid) TO authenticated;

-- Ensure admin_tk and teacher can read/manage academic master tables
DROP POLICY IF EXISTS "students_select_admin_or_guardian" ON public.students;
CREATE POLICY "students_select_admin_or_guardian" ON public.students
FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(), 'admin')
  OR public.has_role(auth.uid(), 'admin_tk')
  OR public.has_role(auth.uid(), 'teacher')
  OR public.is_guardian_of(id)
);

DROP POLICY IF EXISTS "students_admin_write" ON public.students;
CREATE POLICY "students_admin_write" ON public.students
FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'admin_tk'))
WITH CHECK (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'admin_tk'));

DROP POLICY IF EXISTS "enrollments_select_admin_or_guardian" ON public.enrollments;
CREATE POLICY "enrollments_select_admin_or_guardian" ON public.enrollments
FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(), 'admin')
  OR public.has_role(auth.uid(), 'admin_tk')
  OR public.has_role(auth.uid(), 'teacher')
  OR public.is_guardian_of(student_id)
);

DROP POLICY IF EXISTS "enrollments_admin_write" ON public.enrollments;
CREATE POLICY "enrollments_admin_write" ON public.enrollments
FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'admin_tk'))
WITH CHECK (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'admin_tk'));

DROP POLICY IF EXISTS "guardians_select_self_or_admin" ON public.guardians;
CREATE POLICY "guardians_select_self_or_admin" ON public.guardians
FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(), 'admin')
  OR public.has_role(auth.uid(), 'admin_tk')
  OR public.has_role(auth.uid(), 'teacher')
  OR user_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = guardians.profile_id AND p.user_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "guardians_admin_write" ON public.guardians;
CREATE POLICY "guardians_admin_write" ON public.guardians
FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'admin_tk'))
WITH CHECK (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'admin_tk'));

DROP POLICY IF EXISTS "student_guardians_select" ON public.student_guardians;
CREATE POLICY "student_guardians_select" ON public.student_guardians
FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(), 'admin')
  OR public.has_role(auth.uid(), 'admin_tk')
  OR public.has_role(auth.uid(), 'teacher')
  OR public.is_guardian_of(student_id)
);

DROP POLICY IF EXISTS "student_guardians_admin_write" ON public.student_guardians;
CREATE POLICY "student_guardians_admin_write" ON public.student_guardians
FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'admin_tk'))
WITH CHECK (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'admin_tk'));
