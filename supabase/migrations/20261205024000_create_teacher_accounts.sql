-- Create Teacher TK A (gurutka@genqupa.com / gurutka01)
-- and Teacher TK B (gurutkb@genqupa.com / gurutkb01)
DO $$
DECLARE
  v_tka_id uuid;
  v_tkb_id uuid;
BEGIN
  -- 1. GURU TK A
  SELECT id INTO v_tka_id FROM auth.users WHERE email = 'gurutka@genqupa.com';

  IF v_tka_id IS NULL THEN
    v_tka_id := gen_random_uuid();
    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at,
      confirmation_token, email_change, email_change_token_new,
      email_change_token_current, recovery_token, phone_change,
      phone_change_token, reauthentication_token
    ) VALUES (
      '00000000-0000-0000-0000-000000000000',
      v_tka_id, 'authenticated', 'authenticated',
      'gurutka@genqupa.com',
      extensions.crypt('gurutka01', extensions.gen_salt('bf')),
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"name":"Guru TK Kelas A","phone":"0000000002"}'::jsonb,
      now(), now(),
      '', '', '', '', '', '', '', ''
    );
  ELSE
    UPDATE auth.users
    SET
      encrypted_password = extensions.crypt('gurutka01', extensions.gen_salt('bf')),
      email_confirmed_at = COALESCE(email_confirmed_at, now()),
      updated_at = now()
    WHERE id = v_tka_id;
  END IF;

  INSERT INTO public.profiles (user_id, name, phone)
  SELECT v_tka_id, 'Guru TK Kelas A', '0000000002'
  WHERE NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = v_tka_id);

  DELETE FROM public.user_roles WHERE user_id = v_tka_id;
  INSERT INTO public.user_roles (user_id, role)
  VALUES (v_tka_id, 'teacher'::public.app_role);

  -- 2. GURU TK B
  SELECT id INTO v_tkb_id FROM auth.users WHERE email = 'gurutkb@genqupa.com';

  IF v_tkb_id IS NULL THEN
    v_tkb_id := gen_random_uuid();
    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at,
      confirmation_token, email_change, email_change_token_new,
      email_change_token_current, recovery_token, phone_change,
      phone_change_token, reauthentication_token
    ) VALUES (
      '00000000-0000-0000-0000-000000000000',
      v_tkb_id, 'authenticated', 'authenticated',
      'gurutkb@genqupa.com',
      extensions.crypt('gurutkb01', extensions.gen_salt('bf')),
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"name":"Guru TK Kelas B","phone":"0000000003"}'::jsonb,
      now(), now(),
      '', '', '', '', '', '', '', ''
    );
  ELSE
    UPDATE auth.users
    SET
      encrypted_password = extensions.crypt('gurutkb01', extensions.gen_salt('bf')),
      email_confirmed_at = COALESCE(email_confirmed_at, now()),
      updated_at = now()
    WHERE id = v_tkb_id;
  END IF;

  INSERT INTO public.profiles (user_id, name, phone)
  SELECT v_tkb_id, 'Guru TK Kelas B', '0000000003'
  WHERE NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = v_tkb_id);

  DELETE FROM public.user_roles WHERE user_id = v_tkb_id;
  INSERT INTO public.user_roles (user_id, role)
  VALUES (v_tkb_id, 'teacher'::public.app_role);
END $$;
