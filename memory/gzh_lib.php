<?php
/**
 * 公众号文章同步 — 抓取 / 解析 / 入库
 *
 * 依赖 config.php（getDB / setting / json_out）
 * 数据表：gzh_articles（文章）、gzh_images（图片二进制）
 * 图片：  存数据库 gzh_images 表（gzh_img.php?aid=..&n=.. 输出），不占 web 空间
 * 配置：  settings 表里 gzh_token / gzh_feeds / gzh_nickname
 */

define('GZH_IMG_DIR', __DIR__ . '/uploads/gzh');

/* ============ 配置 ============ */

function gzh_setting($key, $default = '') {
    $v = setting('gzh_' . $key, '');
    return ($v === '' || $v === null) ? $default : $v;
}

function gzh_set_setting($key, $value) {
    try {
        getDB()->prepare('INSERT INTO `settings` (`key`,`value`) VALUES (?,?) ON DUPLICATE KEY UPDATE `value`=VALUES(`value`)')
               ->execute(['gzh_' . $key, $value]);
        return true;
    } catch (Exception $e) { return false; }
}

function gzh_token() {
    $t = gzh_setting('token', '');
    if ($t === '') {
        $t = bin2hex(random_bytes(12));
        gzh_set_setting('token', $t);
    }
    return $t;
}

function gzh_feeds() {
    $raw = gzh_setting('feeds', '[]');
    $a = json_decode($raw, true);
    return is_array($a) ? $a : [];
}

function gzh_nickname() {
    return gzh_setting('nickname', '2023级7班成长故事');
}

/**
 * 同步对象（本班老师的公众号）
 * 只认这个号的文章，粘错别的公众号链接会被直接拒绝。
 */
function gzh_account() {
    return [
        'name' => gzh_nickname(),
        'biz'  => gzh_setting('biz', 'MzYyMTM1MDMyNQ=='),
        'gh'   => gzh_setting('gh', 'gh_4b239597248b'),
        'wxid' => gzh_setting('wxid', 'LYTQWM19872012'),
    ];
}

/* ============ 建表 ============ */

function gzh_table() {
    static $ok = null;
    if ($ok !== null) return $ok;
    try {
        getDB()->exec("CREATE TABLE IF NOT EXISTS `gzh_articles` (
            `id` int NOT NULL AUTO_INCREMENT,
            `aid` varchar(16) NOT NULL,
            `title` varchar(255) NOT NULL DEFAULT '',
            `author` varchar(100) NOT NULL DEFAULT '',
            `digest` text,
            `cover` varchar(500) NOT NULL DEFAULT '',
            `url` varchar(1000) NOT NULL DEFAULT '',
            `publish_ts` int NOT NULL DEFAULT 0,
            `publish_text` varchar(20) NOT NULL DEFAULT '',
            `content` mediumtext,
            `images` int NOT NULL DEFAULT 0,
            `fetched_at` datetime DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (`id`),
            UNIQUE KEY `uk_aid` (`aid`),
            KEY `idx_ts` (`publish_ts`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
        $ok = true;
    } catch (Exception $e) {
        $ok = false;
    }
    return $ok;
}

/* ============ HTTP ============ */

function gzh_ua() {
    return 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.44(0x18002c2d) NetType/WIFI Language/zh_CN';
}

function gzh_http($url, $headers = [], $timeout = 25) {
    $body = '';
    $code = 0;
    $eff  = $url;
    $err  = '';

    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_MAXREDIRS      => 5,
            CURLOPT_TIMEOUT        => $timeout,
            CURLOPT_CONNECTTIMEOUT => 10,
            CURLOPT_USERAGENT      => gzh_ua(),
            CURLOPT_HTTPHEADER     => array_merge([
                'Accept: text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                'Accept-Language: zh-CN,zh;q=0.9',
            ], $headers),
            CURLOPT_ENCODING       => '',
            CURLOPT_SSL_VERIFYPEER => false,
            CURLOPT_SSL_VERIFYHOST => 0,
        ]);
        $body = curl_exec($ch);
        $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $e    = (string)curl_getinfo($ch, CURLINFO_EFFECTIVE_URL);
        if ($e !== '') $eff = $e;
        $err  = (string)curl_error($ch);
        curl_close($ch);
        if ($body === false) $body = '';
    } else {
        $ctx = stream_context_create([
            'http' => [
                'method' => 'GET', 'timeout' => $timeout, 'follow_location' => 1, 'max_redirects' => 5,
                'user_agent' => gzh_ua(), 'ignore_errors' => true,
                'header' => implode("\r\n", array_merge(['Accept-Language: zh-CN,zh;q=0.9'], $headers)),
            ],
            'ssl' => ['verify_peer' => false, 'verify_peer_name' => false],
        ]);
        $body = @file_get_contents($url, false, $ctx);
        if (isset($http_response_header[0]) && preg_match('/\s(\d{3})\s/', $http_response_header[0], $m)) $code = (int)$m[1];
        if ($body === false) { $body = ''; $err = 'file_get_contents 失败'; }
    }
    return ['code' => $code, 'body' => $body, 'url' => $eff, 'err' => $err];
}

/* ============ 工具 ============ */

/** 按北京时间格式化成 Y-m-d（文章里的 ct 是 UTC 时间戳，主机时区不可靠时也能对） */
function gzh_date($ts) {
    try {
        $d = new DateTime('@' . (int)$ts);
        $d->setTimezone(new DateTimeZone('Asia/Shanghai'));
        return $d->format('Y-m-d');
    } catch (Exception $e) {
        return date('Y-m-d', (int)$ts);
    }
}

function gzh_aid($url) {
    $p = parse_url($url);
    $qs = [];
    if (!empty($p['query'])) parse_str($p['query'], $qs);
    if (!empty($qs['mid'])) {
        return substr(md5(($qs['__biz'] ?? '') . '_' . $qs['mid'] . '_' . ($qs['idx'] ?? '1')), 0, 12);
    }
    if (!empty($p['path']) && preg_match('#/s/([A-Za-z0-9_\-]+)#', $p['path'], $m)) {
        return substr(md5($m[1]), 0, 12);
    }
    return substr(md5($url), 0, 12);
}

/* ============ 图片（存数据库） ============ */

function gzh_img_table() {
    static $ok = null;
    if ($ok !== null) return $ok;
    try {
        getDB()->exec("CREATE TABLE IF NOT EXISTS `gzh_images` (
            `id` int NOT NULL AUTO_INCREMENT,
            `aid` varchar(16) NOT NULL,
            `name` varchar(64) NOT NULL,
            `mime` varchar(30) NOT NULL DEFAULT 'image/jpeg',
            `bytes` int NOT NULL DEFAULT 0,
            `data` mediumblob NOT NULL,
            `remote` varchar(500) DEFAULT NULL,
            PRIMARY KEY (`id`),
            UNIQUE KEY `uk_aid_name` (`aid`,`name`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
        $ok = true;
    } catch (Exception $e) {
        $ok = false;
    }
    return $ok;
}

/** 按文件头判断图片类型，不是图片返回 null */
function gzh_img_ext($head) {
    if (strncmp($head, "\xFF\xD8", 2) === 0) return 'jpg';
    if (strncmp($head, "\x89PNG", 4) === 0) return 'png';
    if (strncmp($head, 'GIF8', 4) === 0) return 'gif';
    if (strncmp($head, 'RIFF', 4) === 0 && substr($head, 8, 4) === 'WEBP') return 'webp';
    return null;
}

function gzh_img_mime($ext) {
    $map = ['jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png', 'gif' => 'image/gif', 'webp' => 'image/webp'];
    $ext = strtolower((string)$ext);
    return $map[$ext] ?? 'application/octet-stream';
}

function gzh_img_url($aid, $name) {
    return 'gzh_img.php?aid=' . $aid . '&n=' . $name;
}

function gzh_img_put($aid, $name, $body) {
    if (!gzh_img_table()) return false;
    $ext = gzh_img_ext(substr($body, 0, 12));
    if ($ext === null) return false;
    try {
        getDB()->prepare('INSERT INTO `gzh_images` (`aid`,`name`,`mime`,`bytes`,`data`) VALUES (?,?,?,?,?)
            ON DUPLICATE KEY UPDATE `mime`=VALUES(`mime`),`bytes`=VALUES(`bytes`),`data`=VALUES(`data`)')
            ->execute([$aid, $name, gzh_img_mime($ext), strlen($body), $body]);
        return true;
    } catch (Exception $e) { return false; }
}

/** 下载一张图并写进数据库，返回文件名（cover.ext / img_N.ext），失败 null */
function gzh_img_store($src, $aid, $index, $maxBytes = 3145728) {
    if (!gzh_img_table()) return null;
    $r = gzh_http($src, ['Referer: https://mp.weixin.qq.com/', 'Accept: image/*,*/*;q=0.8'], 20);
    $body = $r['body'];
    if ($body === '' || strlen($body) > $maxBytes) return null;
    $ext = gzh_img_ext(substr($body, 0, 12));
    if ($ext === null) return null;

    $name = $index === 0 ? 'cover.' . $ext : 'img_' . $index . '.' . $ext;
    if (!gzh_img_put($aid, $name, $body)) return null;
    return $name;
}

/** 查一张图（给 gzh_img.php 用） */
function gzh_img_get($aid, $name) {
    try {
        $st = getDB()->prepare('SELECT `mime`, `bytes`, `data`, `remote` FROM `gzh_images` WHERE `aid` = ? AND `name` = ? LIMIT 1');
        $st->execute([$aid, $name]);
        $row = $st->fetch(PDO::FETCH_ASSOC);
        return $row ?: null;
    } catch (Exception $e) {
        // 老库还没加 remote 列时退回旧查询
        try {
            $st = getDB()->prepare('SELECT `mime`, `bytes`, `data` FROM `gzh_images` WHERE `aid` = ? AND `name` = ? LIMIT 1');
            $st->execute([$aid, $name]);
            $row = $st->fetch(PDO::FETCH_ASSOC);
            return $row ?: null;
        } catch (Exception $e2) { return null; }
    }
}

/** 把以前抓在磁盘 uploads/gzh 里的老图片搬进数据库，并把文章里图片地址改过来 */
function gzh_img_migrate() {
    if (!gzh_img_table()) return ['ok' => false, 'error' => '建表失败'];
    $moved = 0; $arts = 0; $err = ''; $kept = 0;
    $legacy = 0;
    if (is_dir(GZH_IMG_DIR)) {
        foreach (glob(GZH_IMG_DIR . '/*', GLOB_ONLYDIR) as $dir) {
            $aid = basename($dir);
            if (!preg_match('/^[a-f0-9]{8,16}$/', $aid)) continue;
            $legacy++;
            // 先看文章在不在库里；不在库里的孤儿目录直接清掉
            try {
                $st = getDB()->prepare('SELECT `id`, `cover`, `content` FROM `gzh_articles` WHERE `aid` = ?');
                $st->execute([$aid]);
                $row = $st->fetch();
            } catch (Exception $e) { $row = null; $err = $e->getMessage(); }

            if ($row) {
                $prefix = 'uploads/gzh/' . $aid . '/';
                $newPrefix = gzh_img_url($aid, '');
                foreach (glob($dir . '/*') as $f) {
                    $name = basename($f);
                    $body = @file_get_contents($f);
                    if ($body === false || $body === '') { $kept++; continue; }
                    if (!preg_match('/^(cover|img_\d+)\.(jpg|jpeg|png|gif|webp)$/', $name)) { @unlink($f); continue; }
                    if (gzh_img_put($aid, $name, $body)) $moved++;
                    else { $kept++; $err = $err !== '' ? $err : '部分图片入库失败'; continue; } // 没存进去的留在磁盘，别删
                    @unlink($f);
                }
                try {
                    $content = str_replace($prefix, $newPrefix, (string)$row['content']);
                    $cover   = str_replace($prefix, $newPrefix, (string)$row['cover']);
                    getDB()->prepare('UPDATE `gzh_articles` SET `content` = ?, `cover` = ? WHERE `id` = ?')
                        ->execute([$content, $cover, $row['id']]);
                    $arts++;
                } catch (Exception $e) { $err = $e->getMessage(); }
            } else {
                foreach (glob($dir . '/*') as $f) @unlink($f);
            }
            @rmdir($dir);
        }
    }
    return ['ok' => true, 'moved' => $moved, 'articles' => $arts, 'legacy' => $legacy, 'kept' => $kept, 'error' => $err];
}

/** 统计还在磁盘上的老图片目录数 */
function gzh_img_legacy_dirs() {
    $n = 0;
    if (is_dir(GZH_IMG_DIR)) {
        foreach (glob(GZH_IMG_DIR . '/*', GLOB_ONLYDIR) as $dir) {
            if (preg_match('/^[a-f0-9]{8,16}$/', basename($dir))) $n++;
        }
    }
    return $n;
}

/* ============ 解析一篇 ============ */

function gzh_parse($html, $url) {
    $res = [
        'title' => '', 'author' => '', 'digest' => '', 'cover_url' => '',
        'publish_ts' => 0, 'content' => '', 'images' => [],
        'user_name' => '', 'biz' => '', 'account_name' => '',
    ];

    // 账号标识（gh_xxx / __biz / 公众号昵称），用于校验是不是本班那个号
    if (preg_match('/var\s+user_name\s*=\s*["\']([^"\']+)["\']/', $html, $m0)) $res['user_name'] = trim($m0[1]);
    if (preg_match('/var\s+biz\s*=\s*["\']([^"\']+)["\']/', $html, $m0)) $res['biz'] = trim($m0[1]);
    if (preg_match('/var\s+nickname\s*=\s*htmlDecode\("([^"]+)"\)/', $html, $m0)) $res['account_name'] = trim(strip_tags($m0[1]));

    $doc = new DOMDocument('1.0', 'UTF-8');
    $prev = libxml_use_internal_errors(true);
    $doc->loadHTML('<meta http-equiv="Content-Type" content="text/html; charset=utf-8">' . $html,
        LIBXML_NOWARNING | LIBXML_NOERROR);
    libxml_clear_errors();
    libxml_use_internal_errors($prev);
    $doc->encoding = 'UTF-8';
    $xp = new DOMXPath($doc);

    $n = $xp->query('//*[@id="activity-name"]');
    if ($n->length) $res['title'] = trim(preg_replace('/\s+/u', ' ', $n->item(0)->textContent));
    if ($res['title'] === '') {
        $m = $xp->query('//meta[@property="og:title"]/@content');
        if ($m->length) $res['title'] = trim($m->item(0)->nodeValue);
    }
    $n = $xp->query('//*[@id="js_name"]');
    if ($n->length) $res['author'] = trim($n->item(0)->textContent);
    $m = $xp->query('//meta[@name="description"]/@content');
    if ($m->length) $res['digest'] = trim($m->item(0)->nodeValue);
    $m = $xp->query('//meta[@property="og:image"]/@content');
    if ($m->length) $res['cover_url'] = trim($m->item(0)->nodeValue);

    if (preg_match('/var\s+ct\s*=\s*["\']?(\d{10})["\']?/', $html, $m2)) $res['publish_ts'] = (int)$m2[1];
    if (!$res['publish_ts']) {
        $n = $xp->query('//*[@id="publish_time"]');
        if ($n->length) $res['publish_ts'] = (int)(strtotime(trim($n->item(0)->textContent)) ?: 0);
    }

    $node = $xp->query('//*[@id="js_content"]')->item(0);
    if (!$node) return $res;

    $aid = gzh_aid($url);

    // 去掉脚本 / 样式 / 内嵌框架等
    foreach (['script', 'style', 'noscript', 'iframe', 'form', 'input', 'button', 'svg', 'canvas', 'audio'] as $bad) {
        foreach (iterator_to_array($xp->query('.//' . $bad, $node)) as $el) {
            if ($el->parentNode) $el->parentNode->removeChild($el);
        }
    }

    // 图片转存数据库
    $i = 0;
    foreach (iterator_to_array($xp->query('.//img', $node)) as $img) {
        $src = $img->getAttribute('data-src');
        if ($src === '') $src = $img->getAttribute('src');
        if ($src === '' || strpos($src, 'data:') === 0) { if ($img->parentNode) $img->parentNode->removeChild($img); continue; }
        if (strpos($src, '//') === 0) $src = 'https:' . $src;
        $i++;
        if ($i > 40) { if ($img->parentNode) $img->parentNode->removeChild($img); continue; }
        $saved = gzh_img_store($src, $aid, $i);
        if ($saved === null) { if ($img->parentNode) $img->parentNode->removeChild($img); continue; }
        $img->setAttribute('src', gzh_img_url($aid, $saved));
        $img->setAttribute('loading', 'lazy');
        $res['images'][] = $saved;
    }

    // 清理属性
    foreach (iterator_to_array($xp->query('.//*', $node)) as $el) {
        foreach (iterator_to_array($el->attributes) as $attr) {
            $name = strtolower($attr->name);
            if (strpos($name, 'on') === 0 ||
                in_array($name, ['id', 'data-src', 'data-srcset', 'srcset', 'data-ratio', 'data-w', 'data-fail', 'contenteditable'], true)) {
                $el->removeAttribute($attr->name);
                continue;
            }
            // 只留安全的链接
            if ($name === 'href') {
                $v = strtolower(trim($attr->value));
                if ($v !== '' && strpos($v, 'http') !== 0 && strpos($v, '#') !== 0 && strpos($v, 'mailto:') !== 0) {
                    $el->removeAttribute('href');
                }
            }
        }
    }

    $out = '';
    foreach ($node->childNodes as $c) $out .= $doc->saveHTML($c);
    $res['content'] = trim($out);

    return $res;
}

/* ============ 抓一篇并入库 ============ */

function gzh_fetch($url) {
    $url = trim($url);
    if ($url === '' || stripos($url, 'http') !== 0) return ['ok' => false, 'error' => '链接不对'];
    if (stripos($url, 'mp.weixin.qq.com') === false) return ['ok' => false, 'error' => '不是公众号文章链接'];

    if (!gzh_table()) return ['ok' => false, 'error' => '建表失败：数据库账号可能没有建表权限'];

    $aid = gzh_aid($url);

    $r = gzh_http($url, ['Referer: https://mp.weixin.qq.com/'], 30);
    if ($r['code'] >= 400 || $r['body'] === '') {
        return ['ok' => false, 'error' => '抓取失败 HTTP ' . $r['code'] . ($r['err'] ? ' / ' . $r['err'] : '')];
    }
    $html = $r['body'];
    if (strpos($html, 'id="js_content"') === false) {
        if (strpos($html, '环境异常') !== false || strpos($html, '去验证') !== false)
            return ['ok' => false, 'error' => '微信要求人机验证（IP 被限流），过一会儿再试'];
        if (strpos($html, '该内容已被发布者删除') !== false || strpos($html, '此内容因违规') !== false)
            return ['ok' => false, 'error' => '原文已被删除或屏蔽'];
        if (strpos($html, '请在微信客户端打开') !== false)
            return ['ok' => false, 'error' => '这篇文章要求在微信里打开'];
        return ['ok' => false, 'error' => '页面里没有正文（可能不是文章页）'];
    }

    $p = gzh_parse($html, $url);
    if ($p['content'] === '') return ['ok' => false, 'error' => '正文解析为空'];

    // 只收本班公众号的文章（公众号标识对不上就拒绝，避免粘错链接）
    $acc = gzh_account();
    $wrong = false;
    if ($acc['gh'] !== '' && $p['user_name'] !== '') {
        $wrong = strcasecmp($acc['gh'], $p['user_name']) !== 0;
    } elseif ($acc['biz'] !== '' && $p['biz'] !== '') {
        $wrong = $acc['biz'] !== $p['biz'];
    }
    if ($wrong) {
        $who = $p['account_name'] !== '' ? $p['account_name'] : ($p['author'] !== '' ? $p['author'] : '其他公众号');
        return ['ok' => false, 'error' => '不是「' . $acc['name'] . '」的文章（这是「' . $who . '」的）'];
    }

    $title  = $p['title'] !== '' ? $p['title'] : '未命名文章';
    $author = $p['author'] !== '' ? $p['author'] : gzh_nickname();
    $ts     = $p['publish_ts'] ?: time();
    $cover  = '';
    if ($p['cover_url'] !== '') {
        $f = gzh_img_store($p['cover_url'], $aid, 0);
        if ($f) $cover = gzh_img_url($aid, $f);
    }
    if ($cover === '' && !empty($p['images'])) $cover = gzh_img_url($aid, $p['images'][0]);

    try {
        $st = getDB()->prepare("INSERT INTO `gzh_articles`
            (`aid`,`title`,`author`,`digest`,`cover`,`url`,`publish_ts`,`publish_text`,`content`,`images`)
            VALUES (?,?,?,?,?,?,?,?,?,?)
            ON DUPLICATE KEY UPDATE `title`=VALUES(`title`),`author`=VALUES(`author`),`digest`=VALUES(`digest`),
              `cover`=VALUES(`cover`),`content`=VALUES(`content`),`images`=VALUES(`images`),`fetched_at`=NOW()");
        $st->execute([$aid, $title, $author, mb_substr($p['digest'], 0, 300), $cover, $r['url'], $ts,
            gzh_date($ts), $p['content'], count($p['images'])]);
    } catch (Exception $e) {
        return ['ok' => false, 'error' => '入库失败：' . $e->getMessage()];
    }

    return ['ok' => true, 'aid' => $aid, 'title' => $title, 'images' => count($p['images'])];
}

/* ============ 同步 ============ */

function gzh_sync($manualLinks = [], $maxPerRun = 3) {
    if (!gzh_table()) return ['ok' => false, 'error' => '建表失败，请确认数据库账号可建表'];

    $pdo = getDB();
    $have = [];
    foreach ($pdo->query('SELECT `aid` FROM `gzh_articles`')->fetchAll() as $row) $have[$row['aid']] = true;

    $candidates = [];
    $errors = [];

    foreach (gzh_feeds() as $feed) {
        $feed = trim((string)$feed);
        if ($feed === '') continue;
        $r = gzh_http($feed, [], 25);
        if ($r['code'] >= 400 || $r['body'] === '') { $errors[] = '源读不到：' . $feed . '（HTTP ' . $r['code'] . '）'; continue; }
        $items = gzh_feed_items($r['body']);
        if (!$items) { $errors[] = '源里没解析到条目：' . $feed; continue; }
        foreach (array_slice($items, 0, 20) as $it) {
            if (!empty($it['link'])) $candidates[$it['link']] = $it;
        }
    }

    foreach ((array)$manualLinks as $l) {
        $l = trim((string)$l);
        if ($l !== '') $candidates[$l] = ['title' => '', 'link' => $l];
    }

    $todo = [];
    foreach ($candidates as $c) {
        $aid = gzh_aid($c['link']);
        if (isset($have[$aid])) continue;
        $todo[] = $c;
        if (count($todo) >= $maxPerRun) break;
    }

    $saved = [];
    foreach ($todo as $c) {
        $res = gzh_fetch($c['link']);
        if ($res['ok']) $saved[] = ['aid' => $res['aid'], 'title' => $res['title']];
        else $errors[] = (!empty($c['title']) ? $c['title'] : $c['link']) . '：' . $res['error'];
    }

    return [
        'ok'      => true,
        'checked' => count($candidates),
        'new'     => count($saved),
        'saved'   => $saved,
        'errors'  => $errors,
        'time'    => date('Y-m-d H:i:s'),
    ];
}

/* ============ RSS ============ */

function gzh_feed_items($xml) {
    $items = [];
    $prev = libxml_use_internal_errors(true);
    $sx = simplexml_load_string($xml, 'SimpleXMLElement', LIBXML_NOCDATA | LIBXML_NOWARNING | LIBXML_NOERROR);
    libxml_clear_errors();
    libxml_use_internal_errors($prev);
    if (!$sx) return $items;

    if (isset($sx->channel->item)) {
        foreach ($sx->channel->item as $it) {
            $link = trim((string)$it->link);
            if ($link === '' && isset($it->guid)) $link = trim((string)$it->guid);
            $items[] = ['title' => trim((string)$it->title), 'link' => $link];
        }
    } elseif (isset($sx->entry)) {
        foreach ($sx->entry as $e) {
            $link = '';
            foreach ($e->link as $l) {
                $a = $l->attributes();
                $rel = (string)($a['rel'] ?? '');
                if ($rel === '' || $rel === 'alternate') { $link = trim((string)($a['href'] ?? '')); break; }
            }
            $items[] = ['title' => trim((string)$e->title), 'link' => $link];
        }
    }
    return $items;
}

/* ============ 查询 / 删除 ============ */

function gzh_list($limit = 60, $offset = 0) {
    if (!gzh_table()) return [];
    try {
        $st = getDB()->prepare('SELECT id,aid,title,author,digest,cover,url,publish_ts,publish_text,images,fetched_at
            FROM `gzh_articles` ORDER BY publish_ts DESC, id DESC LIMIT ' . (int)$limit . ' OFFSET ' . (int)$offset);
        $st->execute();
        return $st->fetchAll();
    } catch (Exception $e) { return []; }
}

function gzh_one($aid) {
    if (!gzh_table()) return null;
    try {
        $st = getDB()->prepare('SELECT * FROM `gzh_articles` WHERE aid = ?');
        $st->execute([$aid]);
        $r = $st->fetch();
        return $r ?: null;
    } catch (Exception $e) { return null; }
}

function gzh_remove($aid) {
    if (!gzh_table()) return false;
    $aid = preg_replace('/[^a-f0-9]/', '', (string)$aid);
    if ($aid === '') return false;
    try {
        getDB()->prepare('DELETE FROM `gzh_articles` WHERE aid = ?')->execute([$aid]);
        try { getDB()->prepare('DELETE FROM `gzh_images` WHERE aid = ?')->execute([$aid]); } catch (Exception $e) {}
    } catch (Exception $e) { return false; }
    $dir = GZH_IMG_DIR . '/' . $aid;
    if (is_dir($dir)) {
        foreach (glob($dir . '/*') as $f) @unlink($f);
        @rmdir($dir);
    }
    return true;
}
