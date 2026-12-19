<?php
/**
 * 公众号文章同步入口（给主机计划任务 / 外部 cron 定时访问）
 *
 *   https://你的二级域名/gzh_cron.php?token=设置里的token
 *   可选：&max=3        本次最多抓几篇
 *         &url=文章链接  顺便抓一篇指定文章（可重复传多个 url）
 *         &urls=多篇链接  换行/空格/逗号分隔，一次抓多篇
 */
require_once __DIR__ . '/config.php';
require_once __DIR__ . '/gzh_lib.php';

$token   = (string)($_GET['token'] ?? $_POST['token'] ?? '');
$isAdmin = !empty($_SESSION['is_admin']);

if (!$isAdmin && !hash_equals(gzh_token(), $token)) {
    http_response_code(403);
    json_out(['ok' => false, 'error' => 'token 不正确']);
}

$manual = [];
foreach (['url', 'u', 'urls'] as $k) {
    if (!empty($_GET[$k])) {
        foreach ((array)$_GET[$k] as $v) {
            foreach (preg_split('/[\s|,]+/', (string)$v) as $u) {
                $u = trim($u);
                if ($u !== '') $manual[] = $u;
            }
        }
    }
}

$max = (int)($_GET['max'] ?? 3);
$max = max(1, min(10, $max));

$res = gzh_sync($manual, $max);

gzh_set_setting('last_time', date('Y-m-d H:i:s'));
gzh_set_setting('last_new', (string)($res['new'] ?? 0));
gzh_set_setting('last_checked', (string)($res['checked'] ?? 0));

json_out($res);
