-- RPC for Admin PAUD (admin / admin_tk) and Admin PPDB (admin_ppdb)
-- to reset a parent's password back to default '123456'
CREATE OR REPLACE FUNCTION public.admin_reset_parent_password(target_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, auth
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_is_admin boolean;
  v_is_non_parent boolean;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = v_caller_id
      AND role IN ('admin', 'admin_tk', 'admin_ppdb')
  ) INTO v_is_admin;

  IF NOT v_is_admin THEN
    RAISE EXCEPTION 'Forbidden: Only Admin PAUD or Admin PPDB can reset parent passwords';
  END IF;

  -- Prevent resetting staff/admin accounts through this endpoint
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = target_user_id
      AND role IN ('admin', 'admin_tk', 'admin_ppdb', 'teacher')
  ) INTO v_is_non_parent;

  IF v_is_non_parent THEN
    RAISE EXCEPTION 'Forbidden: Can only reset parent accounts';
  END IF;

  UPDATE auth.users
  SET
    encrypted_password = extensions.crypt('123456', extensions.gen_salt('bf')),
    updated_at = now()
  WHERE id = target_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not found';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_reset_parent_password(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_reset_parent_password(uuid) TO authenticated;

-- Ensure admin_ppdb can read profiles for ApplicantList
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
CREATE POLICY "Users can view own profile" ON public.profiles
FOR SELECT TO authenticated
USING (
  user_id = auth.uid()
  OR public.has_role(auth.uid(), 'admin')
  OR public.has_role(auth.uid(), 'admin_tk')
  OR public.has_role(auth.uid(), 'admin_ppdb')
);
