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
if ($row) {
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