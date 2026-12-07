-- TA 2026/2027 TK/PAUD Tunas GenQuPa Student Progress Report Revamp
-- Idempotent migration: preserves historical scores (deactivates replaced indicators, never hard-deletes)

-- 1. Add Tahsin & Tahfizh progress JSONB columns to student_reports
ALTER TABLE public.student_reports
  ADD COLUMN IF NOT EXISTS tahsin_progress jsonb DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS tahfizh_progress jsonb DEFAULT '{}'::jsonb;

-- 2. Deactivate replaced indicators in Bagian II, IV, V (keep Bagian III 10 Islamic indicators intact)
UPDATE public.assessment_indicators
SET is_active = false
WHERE category IN ('habituation_checklist', 'pembiasaan', 'habituation', 'motorik', 'life_skill', 'holistic', 'holistik');

-- 3. Insert finalized active indicators for Bagian II (44), Bagian IV (6), Bagian V (9)
INSERT INTO public.assessment_indicators (category, sub_category, title_id, title_en, scale_type, sort_order, is_active)
VALUES
  -- BAGIAN II: Motorik Halus / Fine Motor (1-10)
  ('habituation_checklist', 'Motorik Halus / Fine Motor', 'Menjiplak atau meniru membuat garis tegak, datar, miring, lengkung, dan lingkaran.', 'Traces or copies vertical, horizontal, diagonal, curved, and circular lines.', 'paud_4', 1, true),
  ('habituation_checklist', 'Motorik Halus / Fine Motor', 'Menggunting sesuai bentuk melingkar, zig-zag, dll.', 'Cuts along circular, zig-zag, and other shapes.', 'paud_4', 2, true),
  ('habituation_checklist', 'Motorik Halus / Fine Motor', 'Menebalkan garis pada bentuk angka dan huruf dengan baik dan rapi.', 'Traces lines on numbers and letters neatly.', 'paud_4', 3, true),
  ('habituation_checklist', 'Motorik Halus / Fine Motor', 'Merekat atau menempel.', 'Glues or pastes materials neatly.', 'paud_4', 4, true),
  ('habituation_checklist', 'Motorik Halus / Fine Motor', 'Melakukan berbagai gerakan koordinasi mata dan tangan.', 'Performs various hand-eye coordination movements.', 'paud_4', 5, true),
  ('habituation_checklist', 'Motorik Halus / Fine Motor', 'Menyusun berbagai bentuk dengan balok atau lego.', 'Builds various shapes using blocks or Lego.', 'paud_4', 6, true),
  ('habituation_checklist', 'Motorik Halus / Fine Motor', 'Mencocok dengan pola.', 'Pokes along patterns accurately.', 'paud_4', 7, true),
  ('habituation_checklist', 'Motorik Halus / Fine Motor', 'Meronce dengan berbagai media (bahan bekas, karton, kain perca, dll.).', 'Beads using various media (recycled materials, cardboard, fabric scraps, etc.).', 'paud_4', 8, true),
  ('habituation_checklist', 'Motorik Halus / Fine Motor', 'Membuat berbagai bentuk menggunakan plastisin, playdough, atau tanah liat.', 'Shapes various forms using plasticine, playdough, or clay.', 'paud_4', 9, true),
  ('habituation_checklist', 'Motorik Halus / Fine Motor', 'Memegang pensil/alat tulis dengan posisi yang benar serta mewarnai dengan rapi.', 'Holds a pencil/writing tool properly and colors neatly.', 'paud_4', 10, true),

  -- BAGIAN II: Motorik Kasar / Gross Motor (11-35)
  ('habituation_checklist', 'Motorik Kasar / Gross Motor', 'Memutar lengan.', 'Rotates arms in circles.', 'paud_4', 11, true),
  ('habituation_checklist', 'Motorik Kasar / Gross Motor', 'Mengayunkan lengan.', 'Swings arms smoothly.', 'paud_4', 12, true),
  ('habituation_checklist', 'Motorik Kasar / Gross Motor', 'Membungkukkan badan.', 'Bends the body forward properly.', 'paud_4', 13, true),
  ('habituation_checklist', 'Motorik Kasar / Gross Motor', 'Senam fantasi bentuk meniru (menirukan gerakan hewan atau tanaman tertiup angin dengan lincah).', 'Performs imitative exercises (imitating animals or plants swaying in the wind briskly).', 'paud_4', 14, true),
  ('habituation_checklist', 'Motorik Kasar / Gross Motor', 'Berjalan maju di atas garis lurus.', 'Walks forward along a straight line.', 'paud_4', 15, true),
  ('habituation_checklist', 'Motorik Kasar / Gross Motor', 'Berjalan mundur di atas garis lurus.', 'Walks backward along a straight line.', 'paud_4', 16, true),
  ('habituation_checklist', 'Motorik Kasar / Gross Motor', 'Berjalan di atas papan titian.', 'Walks across a balance beam.', 'paud_4', 17, true),
  ('habituation_checklist', 'Motorik Kasar / Gross Motor', 'Menendang bola dengan kaki.', 'Kicks a ball with the foot.', 'paud_4', 18, true),
  ('habituation_checklist', 'Motorik Kasar / Gross Motor', 'Menggulirkan bola.', 'Rolls a ball accurately.', 'paud_4', 19, true),
  ('habituation_checklist', 'Motorik Kasar / Gross Motor', 'Menangkap bola.', 'Catches a ball.', 'paud_4', 20, true),
  ('habituation_checklist', 'Motorik Kasar / Gross Motor', 'Melambungkan bola dengan 2 tangan.', 'Tosses a ball with both hands.', 'paud_4', 21, true),
  ('habituation_checklist', 'Motorik Kasar / Gross Motor', 'Berjalan dengan tumit.', 'Walks on heels.', 'paud_4', 22, true),
  ('habituation_checklist', 'Motorik Kasar / Gross Motor', 'Berjalan dengan jinjit.', 'Walks on tiptoes.', 'paud_4', 23, true),
  ('habituation_checklist', 'Motorik Kasar / Gross Motor', 'Berjalan zig-zag.', 'Walks in a zig-zag path.', 'paud_4', 24, true),
  ('habituation_checklist', 'Motorik Kasar / Gross Motor', 'Berjalan ke samping kanan.', 'Walks sideways to the right.', 'paud_4', 25, true),
  ('habituation_checklist', 'Motorik Kasar / Gross Motor', 'Berjalan ke samping kiri.', 'Walks sideways to the left.', 'paud_4', 26, true),
  ('habituation_checklist', 'Motorik Kasar / Gross Motor', 'Melompat ke berbagai arah dengan dua kaki.', 'Jumps in various directions with both feet.', 'paud_4', 27, true),
  ('habituation_checklist', 'Motorik Kasar / Gross Motor', 'Meloncat dari ketinggian 20â€“30 cm.', 'Leaps from a height of 20â€“30 cm.', 'paud_4', 28, true),
  ('habituation_checklist', 'Motorik Kasar / Gross Motor', 'Berdiri dengan tumit dengan seimbang.', 'Balances while standing on heels.', 'paud_4', 29, true),
  ('habituation_checklist', 'Motorik Kasar / Gross Motor', 'Berdiri di atas satu kaki dengan seimbang.', 'Balances while standing on one foot.', 'paud_4', 30, true),
  ('habituation_checklist', 'Motorik Kasar / Gross Motor', 'Berlari berbagai arah dengan seimbang.', 'Runs in various directions with balance.', 'paud_4', 31, true),
  ('habituation_checklist', 'Motorik Kasar / Gross Motor', 'Merayap dengan berbagai variasi.', 'Creeps/crawls low in various ways.', 'paud_4', 32, true),
  ('habituation_checklist', 'Motorik Kasar / Gross Motor', 'Merangkak dengan berbagai variasi.', 'Crawls on hands and knees in various ways.', 'paud_4', 33, true),
  ('habituation_checklist', 'Motorik Kasar / Gross Motor', 'Menaiki tangga dengan kaki secara bergantian.', 'Climbs stairs alternating feet.', 'paud_4', 34, true),
  ('habituation_checklist', 'Motorik Kasar / Gross Motor', 'Memanjat, bergelantung, dan menjaga keseimbangan serta keselamatan diri saat bermain di area playground.', 'Climbs, hangs, and maintains balance and personal safety while playing on the playground.', 'paud_4', 35, true),

  -- BAGIAN II: Life Skill â€” Kemandirian / Independence (36-38)
  ('habituation_checklist', 'Life Skill â€” Kemandirian / Independence', 'Mengikuti kegiatan pembelajaran di sekolah secara mandiri serta terampil dalam toilet training dan kebersihan diri.', 'Participates in school learning independently and demonstrates good toilet training and personal hygiene.', 'paud_4', 36, true),
  ('habituation_checklist', 'Life Skill â€” Kemandirian / Independence', 'Merapikan mainan dan alat belajar setelah digunakan serta membuang sampah pada tempatnya.', 'Tidies up toys and learning tools after use and disposes of trash properly.', 'paud_4', 37, true),
  ('habituation_checklist', 'Life Skill â€” Kemandirian / Independence', 'Meminta izin sebelum meminjam barang atau meninggalkan kegiatan.', 'Asks permission before borrowing items or leaving activities.', 'paud_4', 38, true),

  -- BAGIAN II: Life Skill â€” Sosial / Social (39-41)
  ('habituation_checklist', 'Life Skill â€” Sosial / Social', 'Tersenyum, bersalaman, serta mengucapkan dan menjawab salam dengan santun kepada guru dan teman.', 'Smiles, shakes hands, and greets/responds to Islamic greetings politely with teachers and peers.', 'paud_4', 39, true),
  ('habituation_checklist', 'Life Skill â€” Sosial / Social', 'Mengucapkan kata santun (tolong, terima kasih, maaf) pada situasi yang sesuai dengan suara yang lembut.', 'Uses polite words (please, thank you, sorry) appropriately with a gentle voice.', 'paud_4', 40, true),
  ('habituation_checklist', 'Life Skill â€” Sosial / Social', 'Mau berbagi mainan/makanan dengan izin serta tidak memukul, mendorong, atau menyakiti teman.', 'Shares toys/food with permission and refrains from hitting, pushing, or hurting peers.', 'paud_4', 41, true),

  -- BAGIAN II: Life Skill â€” Kedisiplinan / Discipline (42-44)
  ('habituation_checklist', 'Life Skill â€” Kedisiplinan / Discipline', 'Mengantre dengan sabar saat menunggu giliran dan berbaris dengan tertib saat berpindah kegiatan.', 'Waits patiently in line for their turn and lines up neatly when transitioning between activities.', 'paud_4', 42, true),
  ('habituation_checklist', 'Life Skill â€” Kedisiplinan / Discipline', 'Menyimak pembelajaran dengan fokus dan tuntas mengikuti instruksi guru.', 'Listens attentively during lessons and follows teacher instructions to completion.', 'paud_4', 43, true),
  ('habituation_checklist', 'Life Skill â€” Kedisiplinan / Discipline', 'Mengikuti kegiatan dzikir pagi dan pembiasaan harian kelas dengan tertib.', 'Participates in morning dhikr and daily classroom routines orderly.', 'paud_4', 44, true),

  -- BAGIAN IV: Praktik Life Skill (1-6)
  ('life_skill', 'Perawatan Diri', 'Mencuci tangan sebelum/sesudah makan, menggosok gigi, dan menggunakan toilet secara mandiri', 'Washes hands before/after meals, brushes teeth, and uses the toilet independently', 'life_skill_3', 1, true),
  ('life_skill', 'Berpakaian', 'Memakai dan melepas sepatu, kaos kaki, serta merapikan pakaian/kerudung/peci', 'Puts on/takes off shoes, socks, and tidies clothes independently', 'life_skill_3', 2, true),
  ('life_skill', 'Makan & Minum', 'Makan dengan tangan kanan sambil duduk, menghabiskan makanan, dan membereskan alat makan', 'Eats with right hand while seated, finishes meal, and cleans up utensils', 'life_skill_3', 3, true),
  ('life_skill', 'Kesehatan & Emosi', 'Mau makan sayur dan buah, minum air putih, istirahat saat lelah, serta mampu menyebut perasaannya (senang, sedih, marah)', 'Eats vegetables and fruits, drinks water, rests when tired, and expresses feelings (happy, sad, angry)', 'life_skill_3', 4, true),
  ('life_skill', 'Kemandirian', 'Menyiapkan tas sekolah sendiri dan berani menyampaikan keinginan tanpa menangis', 'Prepares own school bag and expresses needs calmly', 'life_skill_3', 5, true),
  ('life_skill', 'Kemandirian', 'Berpisah dari orang tua dengan tenang saat tiba di sekolah serta mau mencoba sendiri sebelum meminta tolong', 'Separates from parents calmly at school and tries independently before asking for help', 'life_skill_3', 6, true),

  -- BAGIAN V: Perkembangan Holistik (1-9)
  ('holistic', 'Sensorial', 'Koordinasi motorik halus (memegang pensil, menggunting, meronce) dan motorik kasar (keseimbangan)', 'Fine motor (pencil grip, cutting, beading) and gross motor (balance) coordination', 'paud_4', 1, true),
  ('holistic', 'Bahasa & Komunikasi', 'Menyimak cerita/instruksi, menceritakan pengalaman, menjawab pertanyaan runtut, serta menunggu giliran bicara', 'Listens to stories/instructions, shares experiences, answers coherently, and waits for their turn to speak', 'paud_4', 2, true),
  ('holistic', 'Membaca', 'Mengenal huruf vokal/konsonan, bunyi fonik dasar, merangkai suku kata sederhana, dan menunjukkan minat membaca buku cerita', 'Recognizes vowels/consonants, basic phonics, blends simple syllables, and shows interest in storybooks', 'paud_4', 3, true),
  ('holistic', 'Menulis / Pramenulis', 'Meniru serta menulis huruf, angka, dan nama diri sendiri dengan posisi pensil yang benar dan rapi', 'Copies and writes letters, numbers, and own name neatly with proper pencil grip', 'paud_4', 4, true),
  ('holistic', 'Berhitung', 'Mengenal bilangan 1â€“20, bentuk geometris, pola sederhana, perbandingan ukuran, serta konsep penjumlahan/pengurangan benda konkret sederhana', 'Recognizes numbers 1â€“20, geometric shapes, simple patterns, size comparisons, and simple concrete addition/subtraction', 'paud_4', 5, true),
  ('holistic', 'Penalaran Kritis & Eksplorasi', 'Mengamati benda/alam sekitar dengan saksama, aktif bertanya ("apa ini?", "kenapa?"), serta menyebut alasan sederhana', 'Observes objects/nature carefully, asks questions actively ("what is this?", "why?"), and gives simple reasons', 'paud_4', 6, true),
  ('holistic', 'Penalaran Kritis & Eksplorasi', 'Mengelompokkan benda berdasarkan warna/bentuk serta mengurutkan benda dari kecil ke besar', 'Classifies objects by color/shape and orders objects from smallest to largest', 'paud_4', 7, true),
  ('holistic', 'Penalaran Kritis & Eksplorasi', 'Menebak hal yang akan terjadi, mencoba menemukan jawaban, dan mengenal sebab-akibat sederhana', 'Predicts what will happen, tries to find answers, and understands simple cause and effect', 'paud_4', 8, true),
  ('holistic', 'Prakarya & Kreativitas', 'Mengeksplorasi warna, melipat (origami), menempel (kolase), berkarya dengan bahan alam/bekas, bercerita tentang karyanya, serta mau mencoba lagi saat gagal', 'Explores colors, origami, collage, crafts with natural/recycled materials, talks about their work, and tries again when failing', 'paud_4', 9, true);
