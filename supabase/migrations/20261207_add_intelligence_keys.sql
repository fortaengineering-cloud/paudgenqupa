-- Add intelligence_keys column to assessment_indicators for explicit Multiple Intelligences mapping
ALTER TABLE public.assessment_indicators
ADD COLUMN IF NOT EXISTS intelligence_keys text[] DEFAULT '{}';
