-- Temporary/sanctioned RLS allowing guardians (parents) to update their own child's biodata & photo_url
DROP POLICY IF EXISTS "students_guardian_update" ON public.students;
CREATE POLICY "students_guardian_update" ON public.students
FOR UPDATE TO authenticated
USING (public.is_guardian_of(id))
WITH CHECK (public.is_guardian_of(id));

-- Allow authenticated guardians/staff to upload & view student profile photos in student-portfolios bucket
DROP POLICY IF EXISTS "student_portfolios_parent_upload_profile" ON storage.objects;
CREATE POLICY "student_portfolios_parent_upload_profile" ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'student-portfolios'
  AND (storage.foldername(name))[1] = 'profile-photos'
);

DROP POLICY IF EXISTS "student_portfolios_parent_read_profile" ON storage.objects;
CREATE POLICY "student_portfolios_parent_read_profile" ON storage.objects
FOR SELECT TO authenticated
USING (bucket_id = 'student-portfolios');
