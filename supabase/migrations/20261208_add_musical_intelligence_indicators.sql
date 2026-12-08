-- Idempotent migration to add age-appropriate Auditory & Rhythmic Intelligence indicators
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
  'Seni, Syair & Ritme',
  'Melantunkan syair atau bait nasihat bernada semangat dan bertepuk tangan dengan gembira.',
  'Recites uplifting poems or rhyming verses and claps along happily.',
  COALESCE((SELECT MAX(sort_order) FROM public.assessment_indicators WHERE category = 'holistic'), 0) + 1,
  true,
  ARRAY['musical']::text[]
WHERE NOT EXISTS (
  SELECT 1 FROM public.assessment_indicators
  WHERE category = 'holistic'
    AND title_id = 'Melantunkan syair atau bait nasihat bernada semangat dan bertepuk tangan dengan gembira.'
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
  'Seni, Syair & Ritme',
  'Mengenal perbedaan bunyi di sekitar, tinggi-rendah suara, dan pola ketukan sederhana.',
  'Recognizes differences in surrounding sounds, vocal pitch, and simple tapping patterns.',
  COALESCE((SELECT MAX(sort_order) FROM public.assessment_indicators WHERE category = 'holistic'), 0) + 1,
  true,
  ARRAY['musical']::text[]
WHERE NOT EXISTS (
  SELECT 1 FROM public.assessment_indicators
  WHERE category = 'holistic'
    AND title_id = 'Mengenal perbedaan bunyi di sekitar, tinggi-rendah suara, dan pola ketukan sederhana.'
);
