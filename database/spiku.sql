-- Pengguna (foto profil boleh kosong = pakai ikon default)
CREATE TABLE users (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email         VARCHAR(120) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,          -- isi dengan hash (bcrypt/argon2), bukan password asli
  name          VARCHAR(40)  NOT NULL,
  photo_url     VARCHAR(255) NULL,              -- path/URL file foto profil
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
);


CREATE TABLE complaints (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ticket     VARCHAR(20)  NOT NULL,             -- format SPK01-DDMMYY
  user_id    INT UNSIGNED NOT NULL,
  is_anon    TINYINT(1)   NOT NULL DEFAULT 0,
  category   ENUM('Fasilitas','Akademik','Administrasi','Layanan kampus','Lainnya') NOT NULL,
  body       TEXT         NOT NULL,
  visibility ENUM('publik','privat') NOT NULL,
  location   VARCHAR(100) NOT NULL DEFAULT '',
  status     ENUM('Menunggu','Diproses','Selesai') NOT NULL DEFAULT 'Menunggu',
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_ticket (ticket),                    -- tidak UNIQUE: format tiket yang sama bisa muncul di hari yang sama
  INDEX idx_visibility_created (visibility, created_at),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Foto pengaduan (maks. 2 per pengaduan, dijaga di aplikasi)
CREATE TABLE complaint_photos (
  id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  complaint_id INT UNSIGNED NOT NULL,
  photo_url    VARCHAR(255) NOT NULL,
  FOREIGN KEY (complaint_id) REFERENCES complaints(id) ON DELETE CASCADE
);

-- Postingan diskusi
CREATE TABLE posts (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id    INT UNSIGNED NOT NULL,
  body       TEXT         NOT NULL,
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Like postingan (satu pengguna satu like per postingan)
CREATE TABLE post_likes (
  post_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  PRIMARY KEY (post_id, user_id),
  FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Balasan (parent_id NULL = balasan utama, terisi = balasan dari balasan)
CREATE TABLE replies (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  post_id    INT UNSIGNED NOT NULL,
  user_id    INT UNSIGNED NOT NULL,
  parent_id  INT UNSIGNED NULL,
  body       TEXT         NOT NULL,
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (post_id)   REFERENCES posts(id)   ON DELETE CASCADE,
  FOREIGN KEY (user_id)   REFERENCES users(id)   ON DELETE CASCADE,
  FOREIGN KEY (parent_id) REFERENCES replies(id) ON DELETE CASCADE
);

-- Like balasan
CREATE TABLE reply_likes (
  reply_id INT UNSIGNED NOT NULL,
  user_id  INT UNSIGNED NOT NULL,
  PRIMARY KEY (reply_id, user_id),
  FOREIGN KEY (reply_id) REFERENCES replies(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id)  REFERENCES users(id)   ON DELETE CASCADE
);

-- Notifikasi
CREATE TABLE notifications (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id    INT UNSIGNED NOT NULL,
  body       VARCHAR(255) NOT NULL,
  link       VARCHAR(100) NULL,                 -- contoh: #/post/12
  is_read    TINYINT(1)   NOT NULL DEFAULT 0,
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user_read (user_id, is_read),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);


-- ============================================================================
-- BAGIAN 2: QUERY
-- ============================================================================

-- ---------- Akun: login, daftar, lupa kata sandi ----------

-- Login: ambil pengguna lewat email, lalu cocokkan password_hash di backend
SELECT
    id,
    email,
    name,
    photo_url,
    password_hash
FROM users
WHERE email = ?;

-- Cek email sudah terdaftar (daftar, dan tombol "Dapatkan kode")
SELECT 1 FROM users WHERE email = ? LIMIT 1;

-- Daftar akun baru
INSERT INTO users (email, password_hash, name)
VALUES (?, ?, ?);

-- Atur ulang kata sandi
UPDATE users
SET password_hash = ?
WHERE email = ?;


-- ---------- Profil: nama & FOTO PROFIL ----------

-- Ambil data profil
SELECT id, email, name, photo_url
FROM users
WHERE id = ?;

-- Ubah nama (nama di pengaduan/postingan/balasan ikut berubah lewat JOIN)
UPDATE users
SET
    name = 'Nama Baru'
WHERE id = 1;

-- =====================================================
-- DATABASE QUERY SPKU
-- SISTEM PENGADUAN DAN DISKUSI MAHASISWA
-- =====================================================


-- =====================================================
-- 1. PROFIL PENGGUNA
-- =====================================================

-- Simpan / ganti foto profil
UPDATE users
SET photo_url = 'uploads/profile/foto.jpg'
WHERE id = 1;


-- Hapus foto profil (kembali ke ikon default)
UPDATE users
SET photo_url = NULL
WHERE id = 1;


-- Ambil path foto lama sebelum dihapus atau diganti
SELECT photo_url
FROM users
WHERE id = 1
  AND photo_url IS NOT NULL;



-- =====================================================
-- 2. BOARD PENGADUAN
-- =====================================================

-- Daftar pengaduan publik + pencarian
SELECT
    c.id,
    c.ticket,
    c.category,
    c.body,
    c.location,
    c.status,
    c.is_anon,
    IF(c.is_anon = 1, 'Anonim', u.name) AS display_name
FROM complaints AS c
JOIN users AS u
    ON u.id = c.user_id
WHERE c.visibility = 'publik'
  AND CONCAT(
        COALESCE(c.body, ''),
        COALESCE(IF(c.is_anon = 1, 'Anonim', u.name), ''),
        COALESCE(c.category, '')
      ) LIKE '%fasilitas%'
ORDER BY c.created_at DESC;


-- Ambil foto pengaduan yang tampil di daftar
SELECT
    complaint_id,
    photo_url
FROM complaint_photos
WHERE complaint_id IN (1, 2, 3)
ORDER BY id ASC;


-- Buat pengaduan baru
INSERT INTO complaints (
    ticket,
    user_id,
    is_anon,
    category,
    body,
    visibility,
    location
)
VALUES (
    'SPK-2026-001',
    1,
    0,
    'Fasilitas',
    'Fasilitas ruang kelas perlu diperbaiki.',
    'publik',
    'Gedung FST'
);


-- Tambah foto pengaduan
INSERT INTO complaint_photos (
    complaint_id,
    photo_url
)
VALUES (
    1,
    'uploads/complaints/foto.jpg'
);



-- =====================================================
-- 3. PROFIL: PENGADUAN MILIK PENGGUNA
-- =====================================================

-- Tampilkan semua pengaduan milik pengguna
SELECT
    id,
    ticket,
    status
FROM complaints
WHERE user_id = 1
ORDER BY created_at DESC;


-- Naikkan status pengaduan satu tingkat (simulasi)
UPDATE complaints
SET status = CASE status
    WHEN 'Menunggu' THEN 'Diproses'
    WHEN 'Diproses' THEN 'Selesai'
    ELSE status
END
WHERE id = 1
  AND user_id = 1;


-- Hapus pengaduan (hanya milik sendiri)
DELETE FROM complaints
WHERE id = 1
  AND user_id = 1;



-- =====================================================
-- 4. BOARD DISKUSI
-- =====================================================

-- Daftar postingan + jumlah balasan, jumlah like,
-- dan status apakah pengguna sudah memberikan like
SELECT
    p.id,
    p.body,
    u.name,

    (SELECT COUNT(*)
     FROM replies AS r
     WHERE r.post_id = p.id) AS reply_count,

    (SELECT COUNT(*)
     FROM post_likes AS l
     WHERE l.post_id = p.id) AS like_count,

    EXISTS (
        SELECT 1
        FROM post_likes AS l
        WHERE l.post_id = p.id
          AND l.user_id = 1
    ) AS liked_by_me

FROM posts AS p
JOIN users AS u
    ON u.id = p.user_id
WHERE CONCAT(
    COALESCE(p.body, ''),
    COALESCE(u.name, '')
) LIKE '%diskusi%'
ORDER BY p.created_at DESC;


-- Buat postingan baru
INSERT INTO posts (
    user_id,
    body
)
VALUES (
    1,
    'Bagaimana pendapat kalian tentang fasilitas kampus?'
);


-- Like postingan
INSERT IGNORE INTO post_likes (
    post_id,
    user_id
)
VALUES (1, 1);


-- Unlike postingan
DELETE FROM post_likes
WHERE post_id = 1
  AND user_id = 1;



-- =====================================================
-- 5. HALAMAN POSTINGAN: BALASAN
-- =====================================================

-- Ambil detail satu postingan
SELECT
    p.id,
    p.user_id,
    p.body,
    u.name
FROM posts AS p
JOIN users AS u
    ON u.id = p.user_id
WHERE p.id = 1;


-- Ambil semua balasan + jumlah like, sub-balasan,
-- dan status apakah pengguna sudah memberikan like
SELECT
    r.id,
    r.parent_id,
    r.body,
    u.name,

    (SELECT COUNT(*)
     FROM reply_likes AS rl
     WHERE rl.reply_id = r.id) AS like_count,

    (SELECT COUNT(*)
     FROM replies AS c
     WHERE c.parent_id = r.id) AS child_count,

    EXISTS (
        SELECT 1
        FROM reply_likes AS rl
        WHERE rl.reply_id = r.id
          AND rl.user_id = 1
    ) AS liked_by_me

FROM replies AS r
JOIN users AS u
    ON u.id = r.user_id
WHERE r.post_id = 1
ORDER BY r.created_at ASC;


-- Kirim balasan utama
INSERT INTO replies (
    post_id,
    user_id,
    parent_id,
    body
)
VALUES (
    1,
    1,
    NULL,
    'Saya setuju dengan pendapat tersebut.'
);


-- Kirim sub-balasan
INSERT INTO replies (
    post_id,
    user_id,
    parent_id,
    body
)
VALUES (
    1,
    1,
    1,
    'Terima kasih atas pendapatnya.'
);


-- Like balasan
INSERT IGNORE INTO reply_likes (
    reply_id,
    user_id
)
VALUES (1, 1);


-- Unlike balasan
DELETE FROM reply_likes
WHERE reply_id = 1
  AND user_id = 1;



-- =====================================================
-- 6. NOTIFIKASI
-- =====================================================

-- Hitung jumlah notifikasi yang belum dibaca
SELECT COUNT(*) AS unread
FROM notifications
WHERE user_id = 1
  AND is_read = 0;


-- Ambil daftar notifikasi (terbaru di atas)
SELECT
    id,
    body,
    link,
    is_read
FROM notifications
WHERE user_id = 1
ORDER BY created_at DESC;


-- Tandai notifikasi sebagai sudah dibaca
UPDATE notifications
SET is_read = 1
WHERE id = 1
  AND user_id = 1;


-- Buat notifikasi baru
INSERT INTO notifications (
    user_id,
    body,
    link
)
VALUES (
    1,
    'Ada aktivitas baru pada akun Anda.',
    '#/notifications'
);


-- Kirim notifikasi kepada pemilik postingan
-- ketika ada balasan dari pengguna lain
INSERT INTO notifications (
    user_id,
    body,
    link
)
SELECT
    p.user_id,
    'Balasan baru di postinganmu',
    CONCAT('#/post/', p.id)
FROM posts AS p
WHERE p.id = 1
  AND p.user_id <> 2;

