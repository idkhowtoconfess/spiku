-- ============================================================================
-- Spiku - data contoh (opsional). Jalankan SETELAH spiku.sql.
-- Akun contoh di sini tidak bisa dipakai login (password_hash '!').
-- Buat akun sendiri lewat halaman Daftar (email berakhiran .ac.id).
-- ============================================================================
USE spiku;

-- =====================================================
-- DATA DUMMY SPKU
-- =====================================================

SET NAMES utf8mb4;

-- =====================================================
-- 1. DATA PENGGUNA
-- =====================================================

INSERT INTO users (
    id,
    email,
    password_hash,
    name
)
VALUES
    (3, 'eiffel@kampus.ac.id',  '!', 'Eiffel Nailah'),
    (4, 'putri@kampus.ac.id',   '!', 'Putri Putra'),
    (5, 'raditya@kampus.ac.id', '!', 'Raditya Dika'),
    (6, 'mhs@kampus.ac.id',     '!', 'Mahasiswa');

-- =====================================================
-- 2. DATA PENGADUAN
-- =====================================================

-- Pengaduan publik
INSERT INTO complaints (
    id,
    ticket,
    user_id,
    is_anon,
    category,
    body,
    visibility,
    location,
    status,
    created_at
)
VALUES
(
    1,
    'SPK01-010126',
    5,
    1,
    'Fasilitas',
    'Dua unit AC di kelas Ibnu Tulun (C.1.5) mati tidak bisa dinyalakan',
    'publik',
    'C.1.5',
    'Diproses',
    '2026-11-05 10:00:00'
),
(
    2,
    'SPK01-010226',
    2,
    0,
    'Akademik',
    'Sebelumnya saya adalah mahasiswi yang masuk di kelas B, namun sewaktu ingin mengambil SKS, matakuliah untuk kelas B sebagian besar sudah penuh dan tidak bisa saya ambil lagi. Padahal sedari awal Kaprodi menyampaikan bahwa kuota kelas akan disesuaikan dengan jumlah mahasiswa.',
    'publik',
    '',
    'Selesai',
    '2026-11-04 09:00:00'
);

-- =====================================================
-- 3. FOTO PENGADUAN
-- =====================================================

-- 'ph' merupakan placeholder untuk tampilan foto dummy
INSERT INTO complaint_photos (
    complaint_id,
    photo_url
)
VALUES
    (1, 'ph'),
    (1, 'ph');

-- =====================================================
-- 4. DATA POSTINGAN
-- =====================================================

INSERT INTO posts (
    id,
    user_id,
    body,
    created_at
)
VALUES
(
    1,
    1,
    'Tips lolos di kelasnya buk Mulan matkul Ilkom. Gak mau sampai ngulang akuuuu😭😭',
    '2026-11-02 08:00:00'
),
(
    2,
    2,
    'Ada yang ikut seminar Technopreneurship dari SEMA FST gak? Bagi nomor salah satu panitianya dong.',
    '2026-11-01 08:00:00'
);

-- =====================================================
-- 5. LIKE POSTINGAN
-- =====================================================

INSERT INTO post_likes (
    post_id,
    user_id
)
VALUES
    (1, 2),
    (1, 3),
    (1, 4),
    (2, 3);

-- =====================================================
-- 6. DATA BALASAN
-- =====================================================

INSERT INTO replies (
    id,
    post_id,
    user_id,
    parent_id,
    body,
    created_at
)
VALUES
(
    1,
    1,
    3,
    NULL,
    'Mudah aja itu, yang penting absen full aja udah bisa dapat B-',
    '2026-11-02 09:00:00'
),
(
    2,
    1,
    4,
    1,
    'Masih kurang itu bang',
    '2026-11-02 09:10:00'
),
(
    3,
    1,
    3,
    1,
    'Tugas harus dikumpul tepat waktu juga sih',
    '2026-11-02 09:20:00'
);

-- =====================================================
-- SELESAI MEMASUKKAN DATA DUMMY
-- =====================================================