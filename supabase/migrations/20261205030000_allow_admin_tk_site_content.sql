-- Allow admin_tk to manage site_content (e.g., principal_name for report cards)
DROP POLICY IF EXISTS "Admin can manage site content" ON public.site_content;
DROP POLICY IF EXISTS "site_content_admin_write" ON public.site_content;
CREATE POLICY "site_content_admin_write" ON public.site_content
FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'admin_tk'))
WITH CHECK (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'admin_tk'));
