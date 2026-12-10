-- Manajemen Kegiatan, Absensi Manual, Presensi Online Wali Murid & Sistem Poin Wali Murid Terbaik

CREATE TABLE IF NOT EXISTS public.kegiatan_wali (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  judul text NOT NULL,
  kategori text,
  deskripsi text,
  tanggal date NOT NULL,
  waktu_mulai time,
  waktu_selesai time,
  lokasi text,
  semester text,
  tahun_ajaran text,
  is_point_enabled boolean NOT NULL DEFAULT true,
  is_online_available boolean NOT NULL DEFAULT false,
  is_presensi_open boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.presensi_kegiatan_wali (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kegiatan_id uuid NOT NULL REFERENCES public.kegiatan_wali(id) ON DELETE CASCADE,
  orangtua_id uuid NOT NULL REFERENCES public.guardians(id) ON DELETE CASCADE,
  status_ayah text NOT NULL DEFAULT 'tidak_hadir'
    CHECK (status_ayah IN ('hadir', 'hadir_online', 'udzur', 'tidak_hadir')),
  status_ibu text NOT NULL DEFAULT 'tidak_hadir'
    CHECK (status_ibu IN ('hadir', 'hadir_online', 'udzur', 'tidak_hadir')),
  status_kehadiran text,
  poin numeric(5,1) NOT NULL DEFAULT 0,
  catatan text,
  waktu_presensi timestamptz NOT NULL DEFAULT now(),
  UNIQUE (kegiatan_id, orangtua_id)
);

CREATE INDEX IF NOT EXISTS idx_kegiatan_wali_tanggal ON public.kegiatan_wali(tanggal DESC);
CREATE INDEX IF NOT EXISTS idx_presensi_kegiatan_wali_kegiatan ON public.presensi_kegiatan_wali(kegiatan_id);
CREATE INDEX IF NOT EXISTS idx_presensi_kegiatan_wali_orangtua ON public.presensi_kegiatan_wali(orangtua_id);

-- RLS Policies
ALTER TABLE public.kegiatan_wali ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.presensi_kegiatan_wali ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.kegiatan_wali TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.presensi_kegiatan_wali TO authenticated;

-- Admin / Staff full CRUD on kegiatan_wali
DROP POLICY IF EXISTS "kegiatan_wali_staff_all" ON public.kegiatan_wali;
CREATE POLICY "kegiatan_wali_staff_all"
ON public.kegiatan_wali
FOR ALL
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.role IN ('admin', 'admin_tk', 'teacher')
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.role IN ('admin', 'admin_tk', 'teacher')
  )
);

-- Parents SELECT on kegiatan_wali
DROP POLICY IF EXISTS "kegiatan_wali_parent_select" ON public.kegiatan_wali;
CREATE POLICY "kegiatan_wali_parent_select"
ON public.kegiatan_wali
FOR SELECT
TO authenticated
USING (true);

-- Admin / Staff full CRUD on presensi_kegiatan_wali
DROP POLICY IF EXISTS "presensi_kegiatan_wali_staff_all" ON public.presensi_kegiatan_wali;
CREATE POLICY "presensi_kegiatan_wali_staff_all"
ON public.presensi_kegiatan_wali
FOR ALL
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.role IN ('admin', 'admin_tk', 'teacher')
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.role IN ('admin', 'admin_tk', 'teacher')
  )
);

-- Parents SELECT own rows in presensi_kegiatan_wali
DROP POLICY IF EXISTS "presensi_kegiatan_wali_parent_select" ON public.presensi_kegiatan_wali;
CREATE POLICY "presensi_kegiatan_wali_parent_select"
ON public.presensi_kegiatan_wali
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.guardians g
    LEFT JOIN public.profiles p ON p.id = g.profile_id
    WHERE g.id = presensi_kegiatan_wali.orangtua_id
      AND p.user_id = auth.uid()
  )
);

-- Parents INSERT own rows when is_presensi_open = true
DROP POLICY IF EXISTS "presensi_kegiatan_wali_parent_insert" ON public.presensi_kegiatan_wali;
CREATE POLICY "presensi_kegiatan_wali_parent_insert"
ON public.presensi_kegiatan_wali
FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.kegiatan_wali kw
    WHERE kw.id = presensi_kegiatan_wali.kegiatan_id
      AND kw.is_presensi_open = true
  )
  AND EXISTS (
    SELECT 1
    FROM public.guardians g
    LEFT JOIN public.profiles p ON p.id = g.profile_id
    WHERE g.id = presensi_kegiatan_wali.orangtua_id
      AND p.user_id = auth.uid()
  )
);

-- Parents UPDATE own rows when is_presensi_open = true
DROP POLICY IF EXISTS "presensi_kegiatan_wali_parent_update" ON public.presensi_kegiatan_wali;
CREATE POLICY "presensi_kegiatan_wali_parent_update"
ON public.presensi_kegiatan_wali
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.kegiatan_wali kw
    WHERE kw.id = presensi_kegiatan_wali.kegiatan_id
      AND kw.is_presensi_open = true
  )
  AND EXISTS (
    SELECT 1
    FROM public.guardians g
    LEFT JOIN public.profiles p ON p.id = g.profile_id
    WHERE g.id = presensi_kegiatan_wali.orangtua_id
      AND p.user_id = auth.uid()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.kegiatan_wali kw
    WHERE kw.id = presensi_kegiatan_wali.kegiatan_id
      AND kw.is_presensi_open = true
  )
  AND EXISTS (
    SELECT 1
    FROM public.guardians g
    LEFT JOIN public.profiles p ON p.id = g.profile_id
    WHERE g.id = presensi_kegiatan_wali.orangtua_id
      AND p.user_id = auth.uid()
  )
);
