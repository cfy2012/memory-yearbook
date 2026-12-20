<?php
/**
 * 加密相册图片输出
 * 地址：enc.php?u=<jsDelivr 上 .bin 密文的地址，urlencode 过>
 * 流程：从 GitHub(jsDelivr) 取回密文 → AES-256-GCM 解密 → 当普通图片输出
 * 密钥在数据库 settings 表 enc_key 里（photo_enc.php 页面可看/生成）
 */
require_once __DIR__ . '/config.php';
if (session_status() === PHP_SESSION_ACTIVE) session_write_close();

function enc_fail($code, $msg) {
    http_response_code($code);
    header('Content-Type: text/plain; charset=utf-8');
    echo $msg;
    exit;
}

$u = trim((string)($_GET['u'] ?? ''));
if ($u === '') enc_fail(400, 'missing u');

$p      = parse_url($u);
$scheme = strtolower((string)($p['scheme'] ?? ''));
$host   = strtolower((string)($p['host'] ?? ''));
$path   = (string)($p['path'] ?? '');
if ($scheme !== 'https' || !preg_match('/(^|\.)jsdelivr\.net$/', $host) || strpos($path, '/gh/') !== 0 || substr($path, -4) !== '.bin') {
    enc_fail(400, 'bad url');
}

if (!function_exists('openssl_decrypt')) enc_fail(500, 'openssl not available');

$keyhex = setting('enc_key', '');
if (!preg_match('/^[0-9a-f]{64}$/', $keyhex)) enc_fail(503, 'no key');
$key = hex2bin($keyhex);

$etag = '"' . substr(sha1($u . '|' . $keyhex), 0, 20) . '"';
header('Cache-Control: public, max-age=604800');
header('ETag: ' . $etag);
if (($_SERVER['HTTP_IF_NONE_MATCH'] ?? '') === $etag) { http_response_code(304); exit; }

/* 取密文（加个小函数，方便 jsDelivr 新文件未生效时回退 raw.githubusercontent.com） */
function enc_fetch($url) {
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_MAXREDIRS      => 5,
            CURLOPT_TIMEOUT        => 20,
            CURLOPT_CONNECTTIMEOUT => 8,
            CURLOPT_USERAGENT      => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36',
            CURLOPT_SSL_VERIFYPEER => false,
            CURLOPT_SSL_VERIFYHOST => 0,
            CURLOPT_ENCODING       => '',
        ]);
        $b = curl_exec($ch);
        $c = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        return [$b === false ? '' : $b, $c];
    }
    $ctx = stream_context_create([
        'http' => ['timeout' => 20, 'ignore_errors' => true],
        'ssl'  => ['verify_peer' => false, 'verify_peer_name' => false],
    ]);
    $b = @file_get_contents($url, false, $ctx);
    return [$b === false ? '' : $b, 0];
}

list($body, $code) = enc_fetch($u);
if ($body === '' || $code >= 400) {
    // jsDelivr 是 CDN 缓存，刚提交的文件可能短暂 404：按 jsDelivr 路径推出 raw GitHub 地址再取一次
    if (preg_match('#^/gh/([^/]+)/([^/@]+)@([^/]+)/(.+)$#', $path, $m)) {
        $rawUrl = 'https://raw.githubusercontent.com/' . $m[1] . '/' . $m[2] . '/' . rawurlencode($m[3]) . '/' . str_replace('%2F', '/', rawurlencode($m[4]));
        list($body2, $code2) = enc_fetch($rawUrl);
        if ($body2 !== '' && $code2 < 400) { $body = $body2; $code = $code2; }
    }
}
if ($body === '' || ($code && $code >= 400)) enc_fail(502, 'fetch failed');
if (strlen($body) > 12 * 1024 * 1024) enc_fail(502, 'too big');

/* 解密：MGZ1 + 1字节类型 + 12字节nonce + 密文 + 16字节tag */
if (substr($body, 0, 4) !== 'MGZ1') enc_fail(502, 'bad file');
$mimes = [1 => 'image/jpeg', 2 => 'image/png', 3 => 'image/gif', 4 => 'image/webp'];
$mimeCode = ord($body[4]);
if (!isset($mimes[$mimeCode])) enc_fail(502, 'bad type');
$nonce = substr($body, 5, 12);
$ct    = substr($body, 17);
if (strlen($ct) < 17) enc_fail(502, 'short file');
$tag = substr($ct, -16);
$ct  = substr($ct, 0, -16);
$plain = openssl_decrypt($ct, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $nonce, $tag);
if ($plain === false) enc_fail(502, 'decrypt failed');

header('Content-Type: ' . $mimes[$mimeCode]);
header('Content-Length: ' . strlen($plain));
header('X-Content-Type-Options: nosniff');
echo $plain;
exit;