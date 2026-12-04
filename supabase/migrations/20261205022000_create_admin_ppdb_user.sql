-- Create Admin PPDB account (adminppdb@genqupa.com / admin@123)
DO $$
DECLARE
  v_user_id uuid;
BEGIN
  SELECT id INTO v_user_id
  FROM auth.users
  WHERE email = 'adminppdb@genqupa.com';

  IF v_user_id IS NULL THEN
    v_user_id := gen_random_uuid();

    INSERT INTO auth.users (
      instance_id,
      id,
      aud,
      role,
      email,
      encrypted_password,
      email_confirmed_at,
      raw_app_meta_data,
      raw_user_meta_data,
      created_at,
      updated_at,
      confirmation_token,
      email_change,
      email_change_token_new,
      email_change_token_current,
      recovery_token,
      phone_change,
      phone_change_token,
      reauthentication_token
    ) VALUES (
      '00000000-0000-0000-0000-000000000000',
      v_user_id,
      'authenticated',
      'authenticated',
      'adminppdb@genqupa.com',
      crypt('admin@123', gen_salt('bf')),
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"name":"Admin PPDB","phone":"0000000001"}'::jsonb,
      now(),
      now(),
      '', '', '', '', '', '', '', ''
    );
  ELSE
    UPDATE auth.users
    SET
      encrypted_password = crypt('admin@123', gen_salt('bf')),
      email_confirmed_at = COALESCE(email_confirmed_at, now()),
      updated_at = now()
    WHERE id = v_user_id;
  END IF;

  -- Ensure profile exists
  INSERT INTO public.profiles (user_id, name, phone)
  SELECT v_user_id, 'Admin PPDB', '0000000001'
  WHERE NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = v_user_id);

  -- Replace role with admin_ppdb
  DELETE FROM public.user_roles WHERE user_id = v_user_id;
  INSERT INTO public.user_roles (user_id, role)
  VALUES (v_user_id, 'admin_ppdb'::public.app_role);
END $$;
