-- Idempotent migration to add age-appropriate Musical Intelligence indicators
INSERT INTO public.assessment_indicators (
  category,
  sub_category,
  title_id,
  title_en,
  sort_order,
  is_active,
  intelligence_keys
)
SELECT
  'holistic',
  'Seni & Musik',
  'Mengikuti irama lagu, tepuk tangan, dan bernyanyi bersama dengan gembira.',
  'Follows song rhythms, claps along, and sings happily together.',
  COALESCE((SELECT MAX(sort_order) FROM public.assessment_indicators WHERE category = 'holistic'), 0) + 1,
  true,
  ARRAY['musical']::text[]
WHERE NOT EXISTS (
  SELECT 1 FROM public.assessment_indicators
  WHERE category = 'holistic'
    AND title_id = 'Mengikuti irama lagu, tepuk tangan, dan bernyanyi bersama dengan gembira.'
);

INSERT INTO public.assessment_indicators (
  category,
  sub_category,
  title_id,
  title_en,
  sort_order,
  is_active,
  intelligence_keys
)
SELECT
  'holistic',
  'Seni & Musik',
  'Mengenal perbedaan bunyi, nada, dan alat musik sederhana di kelas.',
  'Recognizes differences in sounds, tones, and simple musical instruments in class.',
  COALESCE((SELECT MAX(sort_order) FROM public.assessment_indicators WHERE category = 'holistic'), 0) + 1,
  true,
  ARRAY['musical']::text[]
WHERE NOT EXISTS (
  SELECT 1 FROM public.assessment_indicators
  WHERE category = 'holistic'
    AND title_id = 'Mengenal perbedaan bunyi, nada, dan alat musik sederhana di kelas.'
);
