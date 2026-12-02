<?php
/* ==========================================================================
   Spiku - API
   Semua permintaan masuk lewat file ini:
     GET  api/index.php?action=state         -> semua data untuk pengguna yang login
     POST api/index.php  {"action": "...", ...} -> aksi (login, buat aduan, dll.)
   ========================================================================== */

require __DIR__ . '/config.php';

const CATS = ['Fasilitas', 'Akademik', 'Administrasi', 'Layanan kampus', 'Lainnya'];
const STATUS = ['Menunggu', 'Diproses', 'Selesai'];


/* ==========================================================================
   Helper
   ========================================================================== */

/* Ambil teks dari input, sudah di-trim */
function str(array $in, string $key): string
{
    $v = $in[$key] ?? '';
    return is_string($v) ? trim($v) : '';
}

function currentUser(): ?array
{
    $uid = $_SESSION['uid'] ?? null;
    if (!$uid) {
        return null;
    }
    return one('SELECT id, email, name, photo_url FROM users WHERE id = ?', [$uid]);
}

function requireUser(): array
{
    $user = currentUser();
    if ($user === null) {
        fail('Sesi berakhir. Silakan masuk lagi.', 401);
    }
    return $user;
}

function startSession(int $userId, bool $remember): void
{
    session_regenerate_id(true);
    $_SESSION['uid'] = $userId;

    if ($remember) {
        setcookie(session_name(), session_id(), [
            'expires'  => time() + REMEMBER_DAYS * 86400,
            'path'     => '/',
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
    }
}

function notify(int $userId, string $body, string $link): void
{
    q('INSERT INTO notifications (user_id, body, link) VALUES (?, ?, ?)', [$userId, $body, $link]);
}

/* Simpan foto (data URL JPEG dari browser) ke folder uploads, kembalikan path-nya */
function saveImage(string $dataUrl): string
{
    $prefix = 'data:image/jpeg;base64,';
    if (strncmp($dataUrl, $prefix, strlen($prefix)) !== 0) {
        throw new InvalidArgumentException('Format foto tidak didukung.');
    }

    $bin = base64_decode(substr($dataUrl, strlen($prefix)), true);
    if ($bin === false || strlen($bin) > MAX_IMAGE_BYTES) {
        throw new InvalidArgumentException('Foto tidak valid atau terlalu besar.');
    }

    $info = @getimagesizefromstring($bin);
    if ($info === false || $info['mime'] !== 'image/jpeg') {
        throw new InvalidArgumentException('File bukan gambar JPEG yang valid.');
    }

    if (!is_dir(UPLOAD_PATH)) {
        mkdir(UPLOAD_PATH, 0755, true);
    }

    $name = bin2hex(random_bytes(16)) . '.jpg';
    if (file_put_contents(UPLOAD_PATH . $name, $bin) === false) {
        throw new RuntimeException('Gagal menyimpan foto.');
    }

    return UPLOAD_URL . $name;
}

/* Hapus file foto dari server (abaikan nilai kosong / placeholder 'ph') */
function deleteImage(?string $url): void
{
    if (!$url || strpos($url, UPLOAD_URL) !== 0) {
        return;
    }
    $file = UPLOAD_PATH . basename($url);
    if (is_file($file)) {
        unlink($file);
    }
}

/* Like/unlike: kalau sudah ada -> hapus, kalau belum -> tambah */
function toggleLike(string $table, string $itemCol, int $itemId, int $userId): void
{
    $st = q("INSERT IGNORE INTO $table ($itemCol, user_id) VALUES (?, ?)", [$itemId, $userId]);
    if ($st->rowCount() === 0) {
        q("DELETE FROM $table WHERE $itemCol = ? AND user_id = ?", [$itemId, $userId]);
    }
}


/* ==========================================================================
   Aksi: state (semua data untuk layar)
   ========================================================================== */
function actionState(array $in = []): void
{
    $me = currentUser();
    if ($me === null) {
        ok(['me' => null, 'complaints' => [], 'posts' => [], 'notifs' => []]);
    }
    $uid = (int) $me['id'];

    /* --- pengaduan: semua yang publik + milik sendiri (termasuk privat) --- */
    $rows = all(
        'SELECT id, ticket, user_id, reporter_name, is_anon, category, body, visibility, location, status
         FROM complaints
         WHERE visibility = ? OR user_id = ?
         ORDER BY created_at DESC, id DESC',
        ['publik', $uid]
    );

    $photos = [];
    if ($rows) {
        $ids = array_column($rows, 'id');
        $marks = implode(',', array_fill(0, count($ids), '?'));
        $sql = "SELECT complaint_id, photo_url FROM complaint_photos WHERE complaint_id IN ($marks) ORDER BY id";
        foreach (all($sql, $ids) as $p) {
            $photos[$p['complaint_id']][] = $p['photo_url'];
        }
    }

    $complaints = [];
    foreach ($rows as $c) {
        $mine = (int) $c['user_id'] === $uid;
        $anon = (bool) $c['is_anon'];

        $complaints[] = [
            'id'     => (string) $c['id'],
            'ticket' => $c['ticket'],
            'by'     => $mine ? (string) $uid : null,        // id pelapor disembunyikan dari orang lain
            'name'   => $anon ? '' : (string) $c['reporter_name'],
            'anon'   => $anon,
            'cat'    => $c['category'],
            'text'   => $c['body'],
            'photos' => $photos[$c['id']] ?? [],
            'pub'    => $c['visibility'],
            'loc'    => $c['location'],
            'status' => (int) array_search($c['status'], STATUS, true),
        ];
    }

    /* --- postingan, like, balasan --- */
    $postLikes = [];
    foreach (all('SELECT post_id, user_id FROM post_likes') as $l) {
        $postLikes[$l['post_id']][] = (string) $l['user_id'];
    }

    $replyLikes = [];
    foreach (all('SELECT reply_id, user_id FROM reply_likes') as $l) {
        $replyLikes[$l['reply_id']][] = (string) $l['user_id'];
    }

    $replies = [];
    $replyRows = all(
        'SELECT r.id, r.post_id, r.parent_id, r.body, u.name
         FROM replies r
         JOIN users u ON u.id = r.user_id
         ORDER BY r.created_at, r.id'
    );
    foreach ($replyRows as $r) {
        $replies[$r['post_id']][] = [
            'id'     => (string) $r['id'],
            'name'   => $r['name'],
            'text'   => $r['body'],
            'likes'  => $replyLikes[$r['id']] ?? [],
            'parent' => $r['parent_id'] === null ? null : (string) $r['parent_id'],
        ];
    }

    $posts = [];
    $postRows = all(
        'SELECT p.id, p.body, u.name
         FROM posts p
         JOIN users u ON u.id = p.user_id
         ORDER BY p.created_at DESC, p.id DESC'
    );
    foreach ($postRows as $p) {
        $posts[] = [
            'id'      => (string) $p['id'],
            'name'    => $p['name'],
            'text'    => $p['body'],
            'likes'   => $postLikes[$p['id']] ?? [],
            'replies' => $replies[$p['id']] ?? [],
        ];
    }

    /* --- notifikasi milik pengguna (terbaru di atas) --- */
    $notifs = [];
    $notifRows = all(
        'SELECT id, body, link, is_read
         FROM notifications
         WHERE user_id = ?
         ORDER BY created_at DESC, id DESC',
        [$uid]
    );
    foreach ($notifRows as $n) {
        $notifs[] = [
            'id'   => (string) $n['id'],
            'text' => $n['body'],
            'read' => (bool) $n['is_read'],
            'link' => $n['link'],
        ];
    }

    ok([
        'me' => [
            'id'    => (string) $uid,
            'email' => $me['email'],
            'name'  => $me['name'],
            'photo' => $me['photo_url'],
        ],
        'complaints' => $complaints,
        'posts'      => $posts,
        'notifs'     => $notifs,
    ]);
}


/* ==========================================================================
   Aksi: akun (login, daftar, keluar, lupa kata sandi)
   ========================================================================== */
function actionLogin(array $in): void
{
    $email = strtolower(str($in, 'email'));
    $pass = str($in, 'pass');

    if ($email === '' || $pass === '') {
        fail('Isi email kampus dan kata sandi dulu.');
    }

    $user = one('SELECT id, password_hash FROM users WHERE email = ?', [$email]);
    if ($user === null || !password_verify($pass, $user['password_hash'])) {
        fail('Email atau kata sandi belum cocok. Coba lagi.', 401);
    }

    startSession((int) $user['id'], !empty($in['remember']));
    ok();
}

function actionRegister(array $in): void
{
    $name = str($in, 'user');
    $email = strtolower(str($in, 'email'));
    $pass = str($in, 'pass');

    if ($name === '') {
        fail('Isi username dulu.');
    }
    if (mb_strlen($name) > 40) {
        fail('Username maksimal 40 karakter.');
    }
    if (strlen($email) > 120 || !preg_match('/^[^\s@]+@[^\s@]+\.ac\.id$/', $email)) {
        fail('Gunakan email kampus berakhiran .ac.id.');
    }
    if (strlen($pass) < 8) {
        fail('Kata sandi minimal 8 karakter.');
    }
    if (strlen($pass) > 72) {
        fail('Kata sandi maksimal 72 karakter.');
    }
    if (one('SELECT 1 FROM users WHERE email = ?', [$email]) !== null) {
        fail('Email ini sudah terdaftar. Silakan masuk.');
    }

    try {
        q(
            'INSERT INTO users (email, password_hash, name) VALUES (?, ?, ?)',
            [$email, password_hash($pass, PASSWORD_DEFAULT), $name]
        );
    } catch (PDOException $e) {
        if ($e->getCode() === '23000') {            // email didaftarkan bersamaan oleh orang lain
            fail('Email ini sudah terdaftar. Silakan masuk.');
        }
        throw $e;
    }

    startSession((int) db()->lastInsertId(), false);
    ok();
}

function actionLogout(array $in): void
{
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        setcookie(session_name(), '', [
            'expires'  => time() - 3600,
            'path'     => '/',
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
    }
    session_destroy();
    ok();
}

/* Dipakai tombol "Dapatkan kode" di halaman lupa kata sandi */
function actionCheckEmail(array $in): void
{
    $email = strtolower(str($in, 'email'));
    ok(['exists' => one('SELECT 1 FROM users WHERE email = ?', [$email]) !== null]);
}

function actionResetPassword(array $in): void
{
    $email = strtolower(str($in, 'email'));
    $code = str($in, 'code');
    $pass = str($in, 'pass');

    $user = one('SELECT id FROM users WHERE email = ?', [$email]);
    if ($user === null) {
        fail('Email belum terdaftar.');
    }
    if (!hash_equals(DEMO_CODE, $code)) {
        fail('Kode verifikasi belum benar.');
    }
    if (strlen($pass) < 8) {
        fail('Kata sandi baru minimal 8 karakter.');
    }
    if (strlen($pass) > 72) {
        fail('Kata sandi maksimal 72 karakter.');
    }

    q('UPDATE users SET password_hash = ? WHERE id = ?', [password_hash($pass, PASSWORD_DEFAULT), $user['id']]);
    ok();
}


/* ==========================================================================
   Aksi: profil (nama & foto profil)
   ========================================================================== */
function actionRename(array $in): void
{
    $me = requireUser();
    $name = str($in, 'name');

    if ($name === '' || mb_strlen($name) > 40) {
        fail('Nama harus diisi, maksimal 40 karakter.');
    }

    q('UPDATE users SET name = ? WHERE id = ?', [$name, $me['id']]);
    q('UPDATE complaints SET reporter_name = ? WHERE user_id = ? AND is_anon = 0', [$name, $me['id']]);
    ok();
}

function actionSetPhoto(array $in): void
{
    $me = requireUser();
    $photo = $in['photo'] ?? '';

    try {
        $url = saveImage(is_string($photo) ? $photo : '');
    } catch (InvalidArgumentException $e) {
        fail($e->getMessage());
    }

    q('UPDATE users SET photo_url = ? WHERE id = ?', [$url, $me['id']]);
    deleteImage($me['photo_url']);             // hapus file foto lama
    ok(['photo' => $url]);
}

function actionDeletePhoto(array $in): void
{
    $me = requireUser();

    q('UPDATE users SET photo_url = NULL WHERE id = ?', [$me['id']]);
    deleteImage($me['photo_url']);
    ok();
}


/* ==========================================================================
   Aksi: pengaduan
   ========================================================================== */
function actionCreateComplaint(array $in): void
{
    $me = requireUser();

    $anon = !empty($in['anon']);
    $name = str($in, 'name');
    $cat = str($in, 'cat');
    $text = str($in, 'text');
    $pub = str($in, 'pub');
    $loc = str($in, 'loc');
    $photos = is_array($in['photos'] ?? null) ? array_values($in['photos']) : [];

    if (!$anon && $name === '') {
        fail('Isi nama atau pilih Anonim.');
    }
    if (!in_array($cat, CATS, true)) {
        fail('Pilih kategori dulu.');
    }
    if ($text === '') {
        fail('Jelaskan apa yang terjadi di Isi Aduan.');
    }
    if (!in_array($pub, ['publik', 'privat'], true)) {
        fail('Pilih metode publikasi.');
    }
    if (mb_strlen($name) > 60) {
        fail('Nama maksimal 60 karakter.');
    }
    if (mb_strlen($loc) > 100) {
        fail('Lokasi maksimal 100 karakter.');
    }
    if (mb_strlen($text) > 5000) {
        fail('Isi aduan maksimal 5.000 karakter.');
    }
    if (count($photos) > 2) {
        fail('Foto maksimal 2.');
    }

    $saved = [];
    try {
        foreach ($photos as $p) {
            $saved[] = saveImage(is_string($p) ? $p : '');
        }

        $pdo = db();
        $pdo->beginTransaction();

        q(
            'INSERT INTO complaints (ticket, user_id, reporter_name, is_anon, category, body, visibility, location)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            ['SPK01-' . date('dmy'), $me['id'], $anon ? null : $name, $anon ? 1 : 0, $cat, $text, $pub, $loc]
        );
        $complaintId = (int) $pdo->lastInsertId();

        foreach ($saved as $url) {
            q('INSERT INTO complaint_photos (complaint_id, photo_url) VALUES (?, ?)', [$complaintId, $url]);
        }

        $pdo->commit();
    } catch (Throwable $e) {
        if (db()->inTransaction()) {
            db()->rollBack();
        }
        foreach ($saved as $url) {
            deleteImage($url);
        }
        if ($e instanceof InvalidArgumentException) {
            fail($e->getMessage());
        }
        throw $e;
    }

    ok();
}

function actionDeleteComplaint(array $in): void
{
    $me = requireUser();
    $id = (int) ($in['id'] ?? 0);

    $complaint = one('SELECT id FROM complaints WHERE id = ? AND user_id = ?', [$id, $me['id']]);
    if ($complaint === null) {
        fail('Pengaduan tidak ditemukan.', 404);
    }

    $urls = array_column(all('SELECT photo_url FROM complaint_photos WHERE complaint_id = ?', [$id]), 'photo_url');

    q('DELETE FROM complaints WHERE id = ?', [$id]);      // foto di tabel ikut terhapus (CASCADE)
    foreach ($urls as $url) {
        deleteImage($url);
    }
    ok();
}

/* Tombol simulasi: naikkan status satu tingkat + kirim notifikasi */
function actionAdvanceStatus(array $in): void
{
    $me = requireUser();
    $id = (int) ($in['id'] ?? 0);

    $c = one('SELECT id, ticket, status FROM complaints WHERE id = ? AND user_id = ?', [$id, $me['id']]);
    if ($c === null) {
        fail('Pengaduan tidak ditemukan.', 404);
    }

    $i = array_search($c['status'], STATUS, true);
    if ($i !== false && $i < count(STATUS) - 1) {
        $next = STATUS[$i + 1];
        q('UPDATE complaints SET status = ? WHERE id = ?', [$next, $c['id']]);
        notify((int) $me['id'], "Status pengaduan {$c['ticket']} Anda berubah: $next", '#/profil');
    }
    ok();
}


/* ==========================================================================
   Aksi: diskusi (postingan, balasan, like)
   ========================================================================== */
function actionCreatePost(array $in): void
{
    $me = requireUser();
    $text = str($in, 'text');

    if ($text === '') {
        fail('Tulis sesuatu dulu sebelum posting.');
    }
    if (mb_strlen($text) > 5000) {
        fail('Postingan maksimal 5.000 karakter.');
    }

    q('INSERT INTO posts (user_id, body) VALUES (?, ?)', [$me['id'], $text]);
    ok();
}

function actionLikePost(array $in): void
{
    $me = requireUser();
    $id = (int) ($in['id'] ?? 0);

    if (one('SELECT 1 FROM posts WHERE id = ?', [$id]) === null) {
        fail('Postingan tidak ditemukan.', 404);
    }
    toggleLike('post_likes', 'post_id', $id, (int) $me['id']);
    ok();
}

function actionCreateReply(array $in): void
{
    $me = requireUser();
    $postId = (int) ($in['post'] ?? 0);
    $text = str($in, 'text');
    $parent = ($in['parent'] ?? null) === null || $in['parent'] === '' ? null : (int) $in['parent'];

    if ($text === '') {
        fail('Tulis balasanmu dulu.');
    }
    if (mb_strlen($text) > 2000) {
        fail('Balasan maksimal 2.000 karakter.');
    }

    $post = one('SELECT id, user_id FROM posts WHERE id = ?', [$postId]);
    if ($post === null) {
        fail('Postingan tidak ditemukan.', 404);
    }
    if ($parent !== null && one('SELECT 1 FROM replies WHERE id = ? AND post_id = ?', [$parent, $postId]) === null) {
        fail('Balasan yang dituju tidak ditemukan.', 404);
    }

    q(
        'INSERT INTO replies (post_id, user_id, parent_id, body) VALUES (?, ?, ?, ?)',
        [$postId, $me['id'], $parent, $text]
    );

    if ((int) $post['user_id'] !== (int) $me['id']) {
        notify((int) $post['user_id'], 'Balasan baru di postinganmu', '#/post/' . $postId);
    }
    ok();
}

function actionLikeReply(array $in): void
{
    $me = requireUser();
    $id = (int) ($in['id'] ?? 0);

    if (one('SELECT 1 FROM replies WHERE id = ?', [$id]) === null) {
        fail('Balasan tidak ditemukan.', 404);
    }
    toggleLike('reply_likes', 'reply_id', $id, (int) $me['id']);
    ok();
}


/* ==========================================================================
   Aksi: notifikasi
   ========================================================================== */
function actionReadNotif(array $in): void
{
    $me = requireUser();
    q('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?', [(int) ($in['id'] ?? 0), $me['id']]);
    ok();
}


/* ==========================================================================
   Router
   ========================================================================== */
$routes = [
    'state'          => 'actionState',
    'login'          => 'actionLogin',
    'register'       => 'actionRegister',
    'logout'         => 'actionLogout',
    'checkEmail'     => 'actionCheckEmail',
    'resetPassword'  => 'actionResetPassword',
    'rename'         => 'actionRename',
    'setPhoto'       => 'actionSetPhoto',
    'deletePhoto'    => 'actionDeletePhoto',
    'createComplaint'=> 'actionCreateComplaint',
    'deleteComplaint'=> 'actionDeleteComplaint',
    'advanceStatus'  => 'actionAdvanceStatus',
    'createPost'     => 'actionCreatePost',
    'likePost'       => 'actionLikePost',
    'createReply'    => 'actionCreateReply',
    'likeReply'      => 'actionLikeReply',
    'readNotif'      => 'actionReadNotif',
];

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $action = $_GET['action'] ?? '';
    $input = [];
    if ($action !== 'state') {
        fail('Metode tidak diizinkan.', 405);
    }
} elseif ($_SERVER['REQUEST_METHOD'] === 'POST') {
    // Wajib JSON: permintaan lintas situs (CSRF) tidak bisa mengirim format ini tanpa izin
    if (stripos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') !== 0) {
        fail('Permintaan tidak valid.', 415);
    }
    $input = json_decode(file_get_contents('php://input'), true);
    if (!is_array($input)) {
        fail('Permintaan tidak valid.');
    }
    $action = is_string($input['action'] ?? null) ? $input['action'] : '';
} else {
    fail('Metode tidak diizinkan.', 405);
}

if (!isset($routes[$action])) {
    fail('Aksi tidak dikenal.', 404);
}

$routes[$action]($input);