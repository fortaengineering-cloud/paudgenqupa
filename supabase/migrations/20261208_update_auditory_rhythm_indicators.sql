-- Idempotent in-place UPDATE for existing assessment_indicators (preserves student scores)
UPDATE public.assessment_indicators
SET sub_category = 'Seni, Syair & Ritme'
WHERE sub_category ILIKE '%musik%';

UPDATE public.assessment_indicators
SET
  title_id = 'Melantunkan syair atau bait nasihat bernada semangat dan bertepuk tangan dengan gembira.',
  title_en = 'Recites uplifting poems or rhyming verses and claps along happily.'
WHERE title_id ILIKE '%Mengikuti irama lagu%' OR title_id ILIKE '%bernyanyi%';

UPDATE public.assessment_indicators
SET
  title_id = 'Mengenal perbedaan bunyi di sekitar, tinggi-rendah suara, dan pola ketukan sederhana.',
  title_en = 'Recognizes differences in surrounding sounds, vocal pitch, and simple tapping patterns.'
WHERE title_id ILIKE '%alat musik%' OR title_id ILIKE '%Mengenal perbedaan bunyi, nada%';
