-- Replace uppercase 'SAW' / 'S.A.W.' in assessment_indicators with Arabic ligature ﷺ (U+FDFA)
UPDATE public.assessment_indicators
SET
  title_id = regexp_replace(title_id, '\yS\.?A\.?W\.?\y', U&'\FDFA', 'g'),
  title_en = regexp_replace(title_en, '\yS\.?A\.?W\.?\y', U&'\FDFA', 'g'),
  description_id = CASE
    WHEN description_id IS NOT NULL THEN regexp_replace(description_id, '\yS\.?A\.?W\.?\y', U&'\FDFA', 'g')
    ELSE NULL
  END,
  description_en = CASE
    WHEN description_en IS NOT NULL THEN regexp_replace(description_en, '\yS\.?A\.?W\.?\y', U&'\FDFA', 'g')
    ELSE NULL
  END
WHERE title_id ~ '\yS\.?A\.?W\.?\y'
   OR title_en ~ '\yS\.?A\.?W\.?\y'
   OR description_id ~ '\yS\.?A\.?W\.?\y'
   OR description_en ~ '\yS\.?A\.?W\.?\y';
