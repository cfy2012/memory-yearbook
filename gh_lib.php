<?php
/**
 * GitHub 加密相册自动上传库
 * 流程：照片明文 → AES-256-GCM 加密（MGZ1 格式，和 tools/photo_encrypt.php、enc.php 一致）
 *       → GitHub Contents API 写入 cfy2012/memory-yearbook-photos
 *       → 返回 enc.php?u=<jsDelivr 密文地址>
 * 配置存在 settings 表：gh_pat / gh_owner / gh_repo / gh_branch
 */

function gh_setting($key, $default = '') {
    try {
        $st = getDB()->prepare('SELECT `value` FROM `settings` WHERE `key` = ? LIMIT 1');
        $st->execute([$key]);
        $v = $st->fetchColumn();
        return ($v === false || $v === null) ? $default : (string)$v;
    } catch (Exception $e) {
        return $default;
    }
}

function gh_save_setting($key, $value) {
    getDB()->prepare('INSERT INTO `settings` (`key`,`value`) VALUES (?,?) ON DUPLICATE KEY UPDATE `value`=VALUES(`value`)')
           ->execute([$key, $value]);
}

function gh_config() {
    $pat = trim(gh_setting('gh_pat', ''));
    return [
        'pat'    => $pat,
        'owner'  => preg_replace('/[^A-Za-z0-9_.\-]/', '', gh_setting('gh_owner', 'cfy2012')) ?: 'cfy2012',
        'repo'   => preg_replace('/[^A-Za-z0-9_.\-]/', '', gh_setting('gh_repo', 'memory-yearbook-photos')) ?: 'memory-yearbook-photos',
        'music_repo' => preg_replace('/[^A-Za-z0-9_.\-]/', '', gh_setting('gh_music_repo', 'memory-yearbook-music')) ?: 'memory-yearbook-music',
        'gzh_repo'   => preg_replace('/[^A-Za-z0-9_.\-]/', '', gh_setting('gh_gzh_repo', 'memory-yearbook-gzh-images')) ?: 'memory-yearbook-gzh-images',
        'branch' => preg_replace('/[^A-Za-z0-9_.\-\/]/', '', gh_setting('gh_branch', 'main')) ?: 'main',
    ];
}

function gh_ready() {
    $c = gh_config();
    return $c['pat'] !== '';
}

/** HTTP 请求（GitHub API 用），返回 [code, body, errno, errmsg] */
function gh_http($method, $url, $headers, $body = null, $timeout = 45) {
    if (!function_exists('curl_init')) return [0, '', -1, 'curl not available'];
    $ch = curl_init($url);
    $opts = [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CUSTOMREQUEST  => $method,
        CURLOPT_HTTPHEADER     => $headers,
        CURLOPT_CONNECTTIMEOUT => 10,
        CURLOPT_TIMEOUT        => $timeout,
        CURLOPT_USERAGENT      => 'memory2026-photo-upload',
        CURLOPT_SSL_VERIFYPEER => true,
        CURLOPT_SSL_VERIFYHOST => 2,
        CURLOPT_HTTP_VERSION   => CURL_HTTP_VERSION_1_1,
    ];
    if ($body !== null) $opts[CURLOPT_POSTFIELDS] = $body;
    curl_setopt_array($ch, $opts);
    $res  = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $errno = curl_errno($ch);
    $errmsg = curl_error($ch);
    // 个别云主机 CA 证书过旧，SSL 握手失败时去掉校验重试一次
    if ($res === false && in_array($errno, [35, 51, 58, 60, 77], true)) {
        curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
        curl_setopt($ch, CURLOPT_SSL_VERIFYHOST, 0);
        $res = curl_exec($ch);
        $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $errno = curl_errno($ch);
        $errmsg = curl_error($ch);
    }
    curl_close($ch);
    return [$code, is_string($res) ? $res : '', $errno, $errmsg];
}

/** 测试 PAT 是否能访问照片仓库，返回 [ok, message] */
function gh_test() {
    $c = gh_config();
    if ($c['pat'] === '') return [false, '还没填 GitHub Token'];
    $url = 'https://api.github.com/repos/' . rawurlencode($c['owner']) . '/' . rawurlencode($c['repo']);
    $h = [
        'Authorization: Bearer ' . $c['pat'],
        'Accept: application/vnd.github+json',
        'X-GitHub-Api-Version: 2022-11-28',
        'Content-Type: application/json',
    ];
    list($code, $body, $errno, $errmsg) = gh_http('GET', $url, $h, null, 20);
    if ($code === 200) {
        $j = json_decode($body, true);
        $perm = $j['permissions']['push'] ?? null;
        if ($perm === false) return [false, 'Token 能读仓库，但没有写入权限（请给 Contents: Read and write）'];
        return [true, '连接成功：' . $c['owner'] . '/' . $c['repo'] . '（分支 ' . $c['branch'] . '）'];
    }
    if ($code === 401) return [false, 'Token 无效或已过期（HTTP 401）'];
    if ($code === 404) return [false, '找不到仓库或 Token 没有该仓库权限（HTTP 404）'];
    if ($code === 403) return [false, '被 GitHub 拒绝（HTTP 403），请检查 Token 权限或限流'];
    return [false, 'GitHub 返回 HTTP ' . $code . ($errmsg ? '（' . $errmsg . '）' : '')];
}

/**
 * 加密图片并上传到 GitHub 照片仓库
 * @param string $plain 图片二进制
 * @param string $ext jpg/png/gif/webp
 * @param string $keyhex settings.enc_key（64位hex）
 * @return array [ok(bool), url(string), error(string)]  url 形如 enc.php?u=...
 */
function gh_upload_photo($plain, $ext, $keyhex) {
    $c = gh_config();
    if ($c['pat'] === '') return [false, '', '未配置 GitHub Token'];
    if (!preg_match('/^[0-9a-f]{64}$/', $keyhex)) return [false, '', '未生成相册加密密钥'];
    if (!function_exists('openssl_encrypt')) return [false, '', '服务器缺少 openssl'];

    $mimeCode = ['jpg' => 1, 'jpeg' => 1, 'png' => 2, 'gif' => 3, 'webp' => 4][strtolower($ext)] ?? 0;
    if ($mimeCode === 0) return [false, '', '不支持的图片格式'];

    $key = hex2bin($keyhex);
    $nonce = random_bytes(12);
    $tag = '';
    $ct = openssl_encrypt($plain, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $nonce, $tag, '', 16);
    if ($ct === false) return [false, '', '加密失败'];
    $bin = 'MGZ1' . chr($mimeCode) . $nonce . $ct . $tag;

    $name = 'p_' . bin2hex(random_bytes(6)) . '.bin';
    $url  = 'https://api.github.com/repos/' . rawurlencode($c['owner']) . '/' . rawurlencode($c['repo']) . '/contents/' . rawurlencode($name);
    $h = [
        'Authorization: Bearer ' . $c['pat'],
        'Accept: application/vnd.github+json',
        'X-GitHub-Api-Version: 2022-11-28',
        'Content-Type: application/json',
    ];
    $payload = json_encode([
        'message' => 'photos: 相册自动上传 ' . $name,
        'content' => base64_encode($bin),
        'branch'  => $c['branch'],
    ], JSON_UNESCAPED_UNICODE);

    $lastErr = '';
    for ($try = 1; $try <= 3; $try++) {
        list($code, $body, $errno, $errmsg) = gh_http('PUT', $url, $h, $payload, 45);
        if ($code === 201 || $code === 200) {
            $remote = 'https://gcore.jsdelivr.net/gh/' . $c['owner'] . '/' . $c['repo'] . '@' . $c['branch'] . '/' . $name;
            return [true, 'enc.php?u=' . urlencode($remote), ''];
        }
        if ($code === 401) return [false, '', 'GitHub Token 无效'];
        if ($code === 403) return [false, '', 'GitHub 拒绝写入（权限不足或限流）'];
        if ($code === 404) return [false, '', '照片仓库不存在或 Token 无权限'];
        $j = json_decode($body, true);
        $lastErr = 'HTTP ' . $code . (isset($j['message']) ? '：' . $j['message'] : '') . ($errmsg ? ' / ' . $errmsg : '');
        if ($code === 409 || $code === 422 || $code === 0 || $errno) { usleep(800000 * $try); continue; }
        break;
    }
    return [false, '', $lastErr ?: 'GitHub 上传失败'];
}

/**
 * 背景音乐上传到另一个仓库（memory-yearbook-music，明文 mp3/ogg/wav/m4a）
 * 成功返回 jsDelivr 直链；前端 <audio> 直接播，不占主机空间
 */
function gh_upload_music($bytes, $ext, $baseName = '') {
    $c = gh_config();
    if ($c['pat'] === '') return [false, '', '未配置 GitHub Token'];
    $ext = strtolower(preg_replace('/[^a-z0-9]/i', '', $ext));
    if (!in_array($ext, ['mp3', 'ogg', 'wav', 'm4a'], true)) return [false, '', '不支持的音频格式'];

    $safe = preg_replace('/[^a-zA-Z0-9_\-]/', '', $baseName);
    $safe = $safe !== '' ? substr($safe, 0, 24) : 'bgm_' . date('Ymd_His');
    $name = $safe . '_' . bin2hex(random_bytes(4)) . '.' . $ext;
    $repo = $c['music_repo'];
    $url  = 'https://api.github.com/repos/' . rawurlencode($c['owner']) . '/' . rawurlencode($repo) . '/contents/' . rawurlencode($name);
    $h = [
        'Authorization: Bearer ' . $c['pat'],
        'Accept: application/vnd.github+json',
        'X-GitHub-Api-Version: 2022-11-28',
        'Content-Type: application/json',
    ];
    $payload = json_encode([
        'message' => 'music: 背景音乐自动上传 ' . $name,
        'content' => base64_encode($bytes),
        'branch'  => $c['branch'],
    ], JSON_UNESCAPED_UNICODE);

    $lastErr = '';
    for ($try = 1; $try <= 3; $try++) {
        list($code, $body, $errno, $errmsg) = gh_http('PUT', $url, $h, $payload, 55);
        if ($code === 201 || $code === 200) {
            return [true, 'https://gcore.jsdelivr.net/gh/' . $c['owner'] . '/' . $repo . '@' . $c['branch'] . '/' . $name, ''];
        }
        if ($code === 401) return [false, '', 'GitHub Token 无效'];
        if ($code === 403) return [false, '', 'GitHub 拒绝写入（Token 没有音乐仓库权限或限流）'];
        if ($code === 404) return [false, '', '音乐仓库 ' . $c['owner'] . '/' . $repo . ' 不存在或 Token 无权限'];
        $j = json_decode($body, true);
        $lastErr = 'HTTP ' . $code . (isset($j['message']) ? '：' . $j['message'] : '') . ($errmsg ? ' / ' . $errmsg : '');
        if ($code === 409 || $code === 422 || $code === 0 || $errno) { usleep(800000 * $try); continue; }
        break;
    }
    return [false, '', $lastErr ?: 'GitHub 上传失败'];
}

/**
 * 公众号文章图片迁移到独立仓库 memory-yearbook-gzh-images（按 aid/name 存）
 * 成功返回 jsDelivr 地址
 */
function gh_upload_gzh_image($aid, $name, $bytes) {
    $c = gh_config();
    if ($c['pat'] === '') return [false, '', '未配置 GitHub Token'];
    if (!preg_match('/^[a-f0-9]{8,16}$/', $aid) || !preg_match('/^(cover|img_\d+)\.(jpg|jpeg|png|gif|webp)$/', $name)) {
        return [false, '', '文件名不合法'];
    }
    $repo = $c['gzh_repo'];
    $path = $aid . '/' . $name;
    $url  = 'https://api.github.com/repos/' . rawurlencode($c['owner']) . '/' . rawurlencode($repo) . '/contents/' . rawurlencode($aid) . '/' . rawurlencode($name);
    $h = [
        'Authorization: Bearer ' . $c['pat'],
        'Accept: application/vnd.github+json',
        'X-GitHub-Api-Version: 2022-11-28',
        'Content-Type: application/json',
    ];
    // 文件已存在时 Contents API 要带 sha 才能覆盖
    $sha = null;
    list($gc, $gb) = gh_http('GET', $url . '?ref=' . rawurlencode($c['branch']), $h, null, 15);
    if ($gc === 200) { $j = json_decode($gb, true); $sha = $j['sha'] ?? null; }
    $payloadArr = [
        'message' => 'gzh: 迁移公众号图片 ' . $path,
        'content' => base64_encode($bytes),
        'branch'  => $c['branch'],
    ];
    if ($sha) $payloadArr['sha'] = $sha;
    $payload = json_encode($payloadArr, JSON_UNESCAPED_UNICODE);

    $lastErr = '';
    for ($try = 1; $try <= 3; $try++) {
        list($code, $body, $errno, $errmsg) = gh_http('PUT', $url, $h, $payload, 45);
        if ($code === 201 || $code === 200) {
            return [true, 'https://gcore.jsdelivr.net/gh/' . $c['owner'] . '/' . $repo . '@' . $c['branch'] . '/' . $aid . '/' . $name, ''];
        }
        if ($code === 401) return [false, '', 'GitHub Token 无效'];
        if ($code === 403) return [false, '', 'GitHub 拒绝写入（Token 没有公众号图片仓库权限或限流）'];
        if ($code === 404) return [false, '', '仓库 ' . $c['owner'] . '/' . $repo . ' 不存在或 Token 无权限'];
        $j = json_decode($body, true);
        $lastErr = 'HTTP ' . $code . (isset($j['message']) ? '：' . $j['message'] : '') . ($errmsg ? ' / ' . $errmsg : '');
        if ($code === 409 || $code === 422 || $code === 0 || $errno) { usleep(800000 * $try); continue; }
        break;
    }
    return [false, '', $lastErr ?: 'GitHub 上传失败'];
}