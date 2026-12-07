-- Non-destructive, idempotent cleanup & standardization of master assessment_indicators
-- Preserves all historical student scores (uses is_active = false, never DELETE)

-- 0. Widen sub_category from varchar(50) to text so bilingual sub-category names fit cleanly
ALTER TABLE public.assessment_indicators
  ALTER COLUMN sub_category TYPE text;

-- 1. BAGIAN II (habituation_checklist):
-- Deactivate old 'pembiasaan' duplicates and re-enable the 3 Motorik Kasar items
UPDATE public.assessment_indicators
SET is_active = false
WHERE category = 'pembiasaan';

UPDATE public.assessment_indicators
SET is_active = true
WHERE category = 'habituation_checklist'
  AND sort_order BETWEEN 1 AND 44;

-- 2. BAGIAN IV (life_skill — exact 13 active items, sort_order 1..13):
UPDATE public.assessment_indicators
SET is_active = false
WHERE category = 'life_skill';

INSERT INTO public.assessment_indicators (category, sub_category, title_id, title_en, scale_type, sort_order, is_active)
VALUES
  ('life_skill', 'Kemandirian & Perawatan Diri / Independence & Self-Care', 'Memakai dan melepas sepatu, kaos kaki, serta merapikan pakaian/kerudung/peci sendiri', 'Puts on/takes off shoes, socks, and tidies clothes independently', 'life_skill_3', 1, true),
  ('life_skill', 'Kemandirian & Perawatan Diri / Independence & Self-Care', 'Makan dengan tangan kanan sambil duduk, menghabiskan makanan, dan membereskan alat makan sendiri', 'Eats with right hand while seated, finishes meal, and cleans up utensils independently', 'life_skill_3', 2, true),
  ('life_skill', 'Kemandirian & Perawatan Diri / Independence & Self-Care', 'Mencuci tangan sebelum/sesudah makan, menggosok gigi, dan menggunakan toilet secara mandiri', 'Washes hands before/after meals, brushes teeth, and uses the toilet independently', 'life_skill_3', 3, true),
  ('life_skill', 'Kemandirian & Perawatan Diri / Independence & Self-Care', 'Menyimpan tas, sepatu, dan botol minum pada tempatnya', 'Puts away bag, shoes, and water bottle in their place', 'life_skill_3', 4, true),
  ('life_skill', 'Kemandirian & Perawatan Diri / Independence & Self-Care', 'Membereskan mainan dan perlengkapan belajar setelah digunakan', 'Tidies up toys and learning supplies after use', 'life_skill_3', 5, true),
  ('life_skill', 'Kemandirian & Perawatan Diri / Independence & Self-Care', 'Mengambil dan meletakkan perlengkapan belajar sendiri', 'Takes and puts away learning supplies independently', 'life_skill_3', 6, true),
  ('life_skill', 'Kemandirian & Perawatan Diri / Independence & Self-Care', 'Mencoba melakukan tugas sederhana sendiri sebelum meminta tolong', 'Tries simple tasks independently before asking for help', 'life_skill_3', 7, true),
  ('life_skill', 'Kemandirian & Perawatan Diri / Independence & Self-Care', 'Berpisah dari orang tua dengan tenang dan mengikuti kegiatan belajar di kelas tanpa ditemani', 'Separates from parents calmly and participates in class independently', 'life_skill_3', 8, true),
  ('life_skill', 'Kemandirian & Perawatan Diri / Independence & Self-Care', 'Merapikan makanan dan minuman yang tumpah secara mandiri', 'Cleans up spilled food and drinks independently', 'life_skill_3', 9, true),
  ('life_skill', 'Kemandirian & Perawatan Diri / Independence & Self-Care', 'Membantu menyapu, mengepel lantai, dan mengelap meja sebelum pulang sekolah', 'Helps sweep, mop the floor, and wipe tables before going home', 'life_skill_3', 10, true),
  ('life_skill', 'Kesehatan, Pengelolaan Emosi & Peduli Lingkungan / Health, Emotional Regulation & Environmental Care', 'Membiasakan makan sayur dan buah, minum air putih, serta beristirahat saat lelah', 'Eats vegetables and fruits, drinks water, and rests when tired', 'life_skill_3', 11, true),
  ('life_skill', 'Kesehatan, Pengelolaan Emosi & Peduli Lingkungan / Health, Emotional Regulation & Environmental Care', 'Mengenali dan mengungkapkan perasaan diri (senang, sedih, marah, lelah) dengan tenang serta berani menyampaikan keinginan tanpa menangis', 'Recognizes and expresses feelings (happy, sad, angry, tired) calmly and communicates needs without crying', 'life_skill_3', 12, true),
  ('life_skill', 'Kesehatan, Pengelolaan Emosi & Peduli Lingkungan / Health, Emotional Regulation & Environmental Care', 'Menjaga kebersihan meja belajar, membuang sampah pada tempatnya, dan menutup keran air setelah digunakan', 'Keeps desk clean, disposes of trash properly, and turns off water taps after use', 'life_skill_3', 13, true);

-- 3. BAGIAN V (holistic — exact 10 active items, sort_order 1..10):
UPDATE public.assessment_indicators
SET is_active = false
WHERE category = 'holistic';

INSERT INTO public.assessment_indicators (category, sub_category, title_id, title_en, scale_type, sort_order, is_active)
VALUES
  ('holistic', 'Sensorial / Sensorial', 'Koordinasi motorik halus (memegang pensil, menggunting, meronce) dan motorik kasar (keseimbangan)', 'Fine motor (pencil grip, cutting, beading) and gross motor (balance) coordination', 'life_skill_3', 1, true),
  ('holistic', 'Bahasa & Komunikasi / Language & Communication', 'Menyimak cerita/instruksi, menceritakan pengalaman, menjawab pertanyaan runtut, serta menunggu giliran bicara', 'Listens to stories/instructions, shares experiences, answers coherently, and waits for their turn to speak', 'life_skill_3', 2, true),
  ('holistic', 'Membaca / Reading', 'Mengenal huruf vokal/konsonan, bunyi fonik dasar, merangkai suku kata sederhana, dan menunjukkan minat membaca buku cerita', 'Recognizes vowels/consonants, basic phonics, blends simple syllables, and shows interest in storybooks', 'life_skill_3', 3, true),
  ('holistic', 'Menulis / Pre-Writing', 'Meniru serta menulis huruf, angka, dan nama diri sendiri dengan posisi pensil yang benar dan rapi', 'Copies and writes letters, numbers, and own name neatly with proper pencil grip', 'life_skill_3', 4, true),
  ('holistic', 'Berhitung & Literasi Numerasi / Numeracy & Financial Literacy', 'Mengenal bilangan 1-20, bentuk geometris, pola sederhana, perbandingan ukuran, penjumlahan/pengurangan benda konkret, serta mengenal pecahan uang sederhana', 'Recognizes numbers 1-20, geometric shapes, patterns, size comparisons, concrete addition/subtraction, and basic currency denominations', 'life_skill_3', 5, true),
  ('holistic', 'Konsep Waktu & Budaya / Time & Cultural Awareness', 'Mengenal urutan waktu (pagi-siang-malam), nama-nama hari, serta bulan Hijriyah dan Masehi', 'Recognizes time sequences (morning-afternoon-night), days of the week, and Hijri & Gregorian months', 'life_skill_3', 6, true),
  ('holistic', 'Penalaran Kritis & Eksplorasi / Critical Thinking & Exploration', 'Mengamati benda/alam sekitar dengan saksama, aktif bertanya ("apa ini?", "kenapa?"), serta menyebut alasan sederhana', 'Observes objects/nature carefully, asks questions actively ("what is this?", "why?"), and gives simple reasons', 'life_skill_3', 7, true),
  ('holistic', 'Klasifikasi & Logika / Classification & Logic', 'Mengelompokkan benda berdasarkan warna/bentuk serta mengurutkan benda dari kecil ke besar', 'Classifies objects by color/shape and orders objects from smallest to largest', 'life_skill_3', 8, true),
  ('holistic', 'Pemecahan Masalah / Problem Solving', 'Menebak hal yang akan terjadi, mencoba menemukan jawaban, dan mengenal sebab-akibat sederhana', 'Predicts what will happen, tries to find answers, and understands simple cause and effect', 'life_skill_3', 9, true),
  ('holistic', 'Prakarya & Kreativitas / Arts & Crafts', 'Mengeksplorasi warna, melipat (origami), menempel (kolase), berkarya dengan bahan alam/bekas, bercerita tentang karyanya, serta mau mencoba lagi saat gagal', 'Explores colors, origami, collage, crafts with natural/recycled materials, talks about their work, and tries again when failing', 'life_skill_3', 10, true);
