<?php
/**
 * 公众号文章图片输出（图片存在数据库 gzh_images 表）
 * 地址：gzh_img.php?aid=<文章id>&n=<cover.jpg | img_1.jpg ...>
 */
require_once __DIR__ . '/config.php';
require_once __DIR__ . '/gzh_lib.php';

// 图片不需要会话，早点放开 session 锁，避免多张图排队加载
if (session_status() === PHP_SESSION_ACTIVE) session_write_close();

$aid  = preg_replace('/[^a-f0-9]/', '', (string)($_GET['aid'] ?? ''));
$name = basename((string)($_GET['n'] ?? ''));
if ($aid === '' || !preg_match('/^(cover|img_\d+)\.(jpg|jpeg|png|gif|webp)$/', $name)) {
    http_response_code(404);
    exit;
}

$etag = '"' . $aid . '-' . $name . '"';
header('Cache-Control: public, max-age=2592000');
header('ETag: ' . $etag);
if (($_SERVER['HTTP_IF_NONE_MATCH'] ?? '') === $etag) {
    http_response_code(304);
    exit;
}

$row = gzh_img_get($aid, $name);

/** 从 GitHub/jsDelivr 拉图；jsDelivr 新文件暂未生效时回退 raw.githubusercontent.com */
function gzh_img_fetch_remote($url) {
    $url = trim((string)$url);
    if ($url === '' || strpos($url, 'https://') !== 0) return '';
    if (!preg_match('#^https://[a-z0-9.\-]*jsdelivr\.net/gh/[^/]+/[^/@]+@[^/]+/[A-Za-z0-9/_\-\.]+$#i', $url)) return '';
    $get = function ($u) {
        if (!function_exists('curl_init')) return '';
        $ch = curl_init($u);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_MAXREDIRS      => 4,
            CURLOPT_TIMEOUT        => 15,
            CURLOPT_CONNECTTIMEOUT => 6,
            CURLOPT_USERAGENT      => 'Mozilla/5.0 memory2026',
            CURLOPT_SSL_VERIFYPEER => false,
            CURLOPT_SSL_VERIFYHOST => 0,
        ]);
        $b = curl_exec($ch);
        $c = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        return ($b !== false && $c < 400) ? $b : '';
    };
    $body = $get($url);
    if ($body !== '') return $body;
    if (preg_match('#^https://[^/]+/gh/([^/]+)/([^/@]+)@([^/]+)/(.+)$#i', $url, $m)) {
        $raw = 'https://raw.githubusercontent.com/' . $m[1] . '/' . $m[2] . '/' . rawurlencode($m[3]) . '/' . $m[4];
        $body = $get($raw);
    }
    return $body;
}

if ($row && !empty($row['remote'])) {
    $remoteBody = gzh_img_fetch_remote($row['remote']);
    if ($remoteBody !== '') {
        header('Content-Type: ' . $row['mime']);
        header('Content-Length: ' . strlen($remoteBody));
        echo $remoteBody;
        exit;
    }
    // 外链暂时拉不到时，若数据库里还有原图就先顶上
    if (isset($row['data']) && $row['data'] !== '') {
        header('Content-Type: ' . $row['mime']);
        header('Content-Length: ' . strlen($row['data']));
        echo $row['data'];
        exit;
    }
}
if ($row && isset($row['data']) && $row['data'] !== '') {
    header('Content-Type: ' . $row['mime']);
    header('Content-Length: ' . strlen($row['data']));
    echo $row['data'];
    exit;
}

// 兼容老数据：以前抓在磁盘 uploads/gzh 里的
$file = GZH_IMG_DIR . '/' . $aid . '/' . $name;
if (is_file($file)) {
    header('Content-Type: ' . gzh_img_mime(pathinfo($name, PATHINFO_EXTENSION)));
    header('Content-Length: ' . filesize($file));
    readfile($file);
    exit;
}

http_response_code(404);
exit;