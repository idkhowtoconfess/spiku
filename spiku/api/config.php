<?php
/* ==========================================================================
   Spiku - konfigurasi & helper dasar
   ========================================================================== */

/* ---------- Pengaturan: sesuaikan dengan MySQL di komputermu ---------- */
const DB_HOST = 'localhost';
const DB_NAME = 'spiku';
const DB_USER = 'root';          // bawaan XAMPP
const DB_PASS = '';              // bawaan XAMPP: kosong

const DEMO_CODE = '123456';      // kode verifikasi uji coba (belum ada pengiriman email)
const REMEMBER_DAYS = 30;        // lama sesi kalau "Ingat saya" dicentang

const UPLOAD_PATH = __DIR__ . '/../uploads/';   // lokasi file di server
const UPLOAD_URL = 'uploads/';                  // alamat file dilihat dari index.html
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;        // maks. 3 MB per foto


/* ---------- Header & zona waktu ---------- */
date_default_timezone_set('Asia/Jakarta');
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');


/* ---------- Respons JSON ---------- */
function respond(array $data, int $status = 200): void
{
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

function ok(array $extra = []): void
{
    respond(['ok' => true] + $extra);
}

function fail(string $message, int $status = 400): void
{
    respond(['ok' => false, 'error' => $message], $status);
}

/* Error tak terduga: catat di log server, tampilkan pesan umum ke pengguna */
set_exception_handler(function (Throwable $e): void {
    error_log('[spiku] ' . $e);
    fail('Terjadi kesalahan di server. Coba lagi nanti.', 500);
});


/* ---------- Database (PDO + prepared statement) ---------- */
function db(): PDO
{
    static $pdo = null;

    if ($pdo === null) {
        $pdo = new PDO(
            'mysql:host=' . DB_HOST . ';dbname=' . DB_NAME . ';charset=utf8mb4',
            DB_USER,
            DB_PASS,
            [
                PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES   => false,
            ]
        );
    }

    return $pdo;
}

/* Jalankan query */
function q(string $sql, array $params = []): PDOStatement
{
    $st = db()->prepare($sql);
    $st->execute($params);
    return $st;
}

/* Ambil satu baris (atau null) */
function one(string $sql, array $params = []): ?array
{
    $row = q($sql, $params)->fetch();
    return $row === false ? null : $row;
}

/* Ambil semua baris */
function all(string $sql, array $params = []): array
{
    return q($sql, $params)->fetchAll();
}


/* ---------- Sesi login (cookie PHP session) ---------- */
ini_set('session.gc_maxlifetime', (string) (REMEMBER_DAYS * 86400));
session_set_cookie_params([
    'lifetime' => 0,          // hilang saat browser ditutup, kecuali "Ingat saya"
    'path'     => '/',
    'httponly' => true,
    'samesite' => 'Lax',
]);
session_start();