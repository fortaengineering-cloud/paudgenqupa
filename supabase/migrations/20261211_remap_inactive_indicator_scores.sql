BEGIN;

CREATE TEMP TABLE _ind_remap ON COMMIT DROP AS
SELECT DISTINCT ON (old_i.id)
  old_i.id AS old_id,
  new_i.id AS new_id,
  (LOWER(TRIM(new_i.title_id)) = LOWER(TRIM(old_i.title_id))) AS is_exact_title
FROM public.assessment_indicators old_i
JOIN public.assessment_indicators new_i
  ON new_i.category = old_i.category
  AND new_i.is_active = true
  AND (
    LOWER(TRIM(new_i.title_id)) = LOWER(TRIM(old_i.title_id))
    OR new_i.sort_order = old_i.sort_order
  )
WHERE old_i.is_active = false
ORDER BY
  old_i.id,
  (LOWER(TRIM(new_i.title_id)) = LOWER(TRIM(old_i.title_id))) DESC,
  new_i.sort_order ASC,
  new_i.id DESC;

-- 1. Hapus item lama jika target indicator aktif sudah ada pada sesi yang sama
DELETE FROM public.student_checklist_items sci
USING _ind_remap m
WHERE sci.indicator_id = m.old_id
  AND EXISTS (
    SELECT 1
    FROM public.student_checklist_items existing
    WHERE existing.session_id = sci.session_id
      AND existing.indicator_id = m.new_id
  );

-- 2. Jika >1 indikator lama memetakan ke new_id yang sama dalam 1 sesi, sisakan 1 yang paling tepat
WITH ranked_checklist AS (
  SELECT
    sci.id,
    ROW_NUMBER() OVER (
      PARTITION BY sci.session_id, m.new_id
      ORDER BY m.is_exact_title DESC, sci.id DESC
    ) AS rn
  FROM public.student_checklist_items sci
  JOIN _ind_remap m ON m.old_id = sci.indicator_id
)
DELETE FROM public.student_checklist_items sci
USING ranked_checklist r
WHERE sci.id = r.id
  AND r.rn > 1;

UPDATE public.student_checklist_items sci
SET indicator_id = m.new_id
FROM _ind_remap m
WHERE sci.indicator_id = m.old_id;

-- 3. Hal yang sama untuk student_report_scores
DELETE FROM public.student_report_scores srs
USING _ind_remap m
WHERE srs.indicator_id = m.old_id
  AND EXISTS (
    SELECT 1
    FROM public.student_report_scores existing
    WHERE existing.report_id = srs.report_id
      AND existing.indicator_id = m.new_id
  );

WITH ranked_report AS (
  SELECT
    srs.id,
    ROW_NUMBER() OVER (
      PARTITION BY srs.report_id, m.new_id
      ORDER BY m.is_exact_title DESC, srs.id DESC
    ) AS rn
  FROM public.student_report_scores srs
  JOIN _ind_remap m ON m.old_id = srs.indicator_id
)
DELETE FROM public.student_report_scores srs
USING ranked_report r
WHERE srs.id = r.id
  AND r.rn > 1;

UPDATE public.student_report_scores srs
SET indicator_id = m.new_id
FROM _ind_remap m
WHERE srs.indicator_id = m.old_id;

COMMIT;
