-- Safe, idempotent deduplication & canonicalization of holistic indicators (11 sub-categories, 12 indicators)
DO $$
DECLARE
  canon RECORD;
  canon_id uuid;
BEGIN
  CREATE TEMP TABLE _canon_holistic (
    sort_order int,
    sub_category text,
    title_id text,
    title_en text,
    intelligence_keys text[],
    match_pattern text
  ) ON COMMIT DROP;

  INSERT INTO _canon_holistic VALUES
    (1, 'Sensorial / Sensorial',
      'Koordinasi motorik halus (memegang pensil, menggunting, meronce) dan motorik kasar (keseimbangan)',
      'Fine motor (pencil grip, cutting, beading) and gross motor (balance) coordination',
      ARRAY['kinesthetic']::text[], '%sensorial%'),
    (2, 'Bahasa & Komunikasi / Language & Communication',
      'Menyimak cerita/instruksi, menceritakan pengalaman, menjawab pertanyaan runtut, serta menunggu giliran bicara',
      'Listens to stories/instructions, shares experiences, answers coherently, and waits for their turn to speak',
      ARRAY['linguistic', 'interpersonal']::text[], '%bahasa%'),
    (3, 'Membaca / Reading',
      'Mengenal huruf vokal/konsonan, bunyi fonik dasar, merangkai suku kata sederhana, dan menunjukkan minat membaca buku cerita',
      'Recognizes vowels/consonants, basic phonics, blends simple syllables, and shows interest in storybooks',
      ARRAY['linguistic']::text[], '%membaca%'),
    (4, 'Menulis / Pre-Writing',
      'Meniru serta menulis huruf, angka, dan nama diri sendiri dengan posisi pensil yang benar dan rapi',
      'Copies and writes letters, numbers, and own name neatly with proper pencil grip',
      ARRAY['linguistic', 'kinesthetic']::text[], '%menulis%'),
    (5, 'Berhitung & Literasi Numerasi / Numeracy & Financial Literacy',
      'Mengenal bilangan 1-20, bentuk geometris, pola sederhana, perbandingan ukuran, penjumlahan/pengurangan benda konkret, serta mengenal pecahan uang sederhana',
      'Recognizes numbers 1-20, geometric shapes, patterns, size comparisons, concrete addition/subtraction, and basic currency denominations',
      ARRAY['logical_mathematical']::text[], '%berhitung%'),
    (6, 'Konsep Waktu & Budaya / Time & Cultural Awareness',
      'Mengenal urutan waktu (pagi-siang-malam), nama-nama hari, serta bulan Hijriyah dan Masehi',
      'Recognizes time sequences (morning-afternoon-night), days of the week, and Hijri & Gregorian months',
      ARRAY['logical_mathematical', 'intrapersonal']::text[], '%waktu%'),
    (7, 'Penalaran Kritis & Eksplorasi / Critical Thinking & Exploration',
      'Mengamati benda/alam sekitar dengan saksama, aktif bertanya ("apa ini?", "kenapa?"), serta menyebut alasan sederhana',
      'Observes objects/nature carefully, asks questions actively ("what is this?", "why?"), and gives simple reasons',
      ARRAY['logical_mathematical', 'naturalist']::text[], '%penalaran%'),
    (8, 'Klasifikasi & Logika / Classification & Logic',
      'Mengelompokkan benda berdasarkan warna/bentuk serta mengurutkan benda dari kecil ke besar',
      'Classifies objects by color/shape and orders objects from smallest to largest',
      ARRAY['logical_mathematical', 'visual_spatial']::text[], '%klasifikasi%'),
    (9, 'Pemecahan Masalah / Problem Solving',
      'Menebak hal yang akan terjadi, mencoba menemukan jawaban, dan mengenal sebab-akibat sederhana',
      'Predicts what will happen, tries to find answers, and understands simple cause and effect',
      ARRAY['logical_mathematical', 'intrapersonal']::text[], '%pemecahan%'),
    (10, 'Prakarya & Kreativitas / Arts & Crafts',
      'Mengeksplorasi warna, melipat (origami), menempel (kolase), berkarya dengan bahan alam/bekas, bercerita tentang karyanya, serta mau mencoba lagi saat gagal',
      'Explores colors, origami, collage, crafts with natural/recycled materials, talks about their work, and tries again when failing',
      ARRAY['visual_spatial', 'intrapersonal', 'naturalist']::text[], '%prakarya%'),
    (11, 'Seni, Syair & Ritme / Arts, Chants & Rhythm',
      'Melantunkan syair atau bait nasihat bernada semangat dan bertepuk tangan dengan gembira.',
      'Recites uplifting poems or rhyming verses and claps along happily.',
      ARRAY['musical', 'interpersonal']::text[], '%syair%'),
    (12, 'Seni, Syair & Ritme / Arts, Chants & Rhythm',
      'Mengenal perbedaan bunyi di sekitar, tinggi-rendah suara, dan pola ketukan sederhana.',
      'Recognizes differences in surrounding sounds, vocal pitch, and simple tapping patterns.',
      ARRAY['musical', 'interpersonal']::text[], '%ketukan%');

  FOR canon IN SELECT * FROM _canon_holistic ORDER BY sort_order LOOP
    SELECT id INTO canon_id
    FROM public.assessment_indicators
    WHERE category = 'holistic' AND title_id = canon.title_id
    ORDER BY sort_order ASC
    LIMIT 1;

    IF canon_id IS NULL THEN
      INSERT INTO public.assessment_indicators (
        category, sub_category, title_id, title_en, sort_order, is_active, intelligence_keys
      ) VALUES (
        'holistic', canon.sub_category, canon.title_id, canon.title_en, canon.sort_order, true, canon.intelligence_keys
      )
      RETURNING id INTO canon_id;
    ELSE
      UPDATE public.assessment_indicators
      SET sub_category = canon.sub_category,
          title_en = canon.title_en,
          sort_order = canon.sort_order,
          is_active = true,
          intelligence_keys = canon.intelligence_keys
      WHERE id = canon_id;
    END IF;

    -- Migrate any scores from duplicate holistic indicators matching this sub-category/title
    UPDATE public.student_report_scores srs
    SET indicator_id = canon_id
    FROM public.assessment_indicators dup
    WHERE srs.indicator_id = dup.id
      AND dup.category = 'holistic'
      AND dup.id <> canon_id
      AND (dup.sub_category ILIKE canon.match_pattern OR dup.title_id ILIKE canon.match_pattern)
      AND NOT EXISTS (
        SELECT 1 FROM public.student_report_scores existing
        WHERE existing.report_id = srs.report_id
          AND existing.indicator_id = canon_id
      );
  END LOOP;

  -- Remove leftover duplicate scores & non-canonical holistic indicators
  DELETE FROM public.student_report_scores srs
  USING public.assessment_indicators ai
  WHERE srs.indicator_id = ai.id
    AND ai.category = 'holistic'
    AND NOT EXISTS (SELECT 1 FROM _canon_holistic c WHERE c.title_id = ai.title_id);

  DELETE FROM public.assessment_indicators ai
  WHERE ai.category = 'holistic'
    AND NOT EXISTS (SELECT 1 FROM _canon_holistic c WHERE c.title_id = ai.title_id);
END $$;
