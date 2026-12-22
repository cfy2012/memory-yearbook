<?php
/**
 * 加密相册 · 管理页（仅管理员）
 * 1) 查看/生成相册加密密钥（本地加密工具要用）
 * 2) 批量导入加密相册外链（每行一条：enc.php?u=... | 标题 | 日期）
 */
require_once __DIR__ . '/config.php';
require_once __DIR__ . '/gh_lib.php';

if (empty($_SESSION['is_admin'])) {
    http_response_code(403);
    header('Content-Type: text/html; charset=utf-8');
    echo '<!doctype html><meta charset="utf-8"><body style="background:#0a0a1a;color:#e2e8f0;font-family:Microsoft YaHei,sans-serif;padding:60px;text-align:center">需要管理员登录。<br><br><a href="admin.php" style="color:#8b8bff">去 admin.php 登录</a>，登录后再回来刷新本页。</body>';
    exit;
}
if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(16));
$csrf = $_SESSION['csrf'];

function encpg_set($key, $value) {
    getDB()->prepare('INSERT INTO `settings` (`key`,`value`) VALUES (?,?) ON DUPLICATE KEY UPDATE `value`=VALUES(`value`)')
           ->execute([$key, $value]);
}

$msg = ''; $errs = [];

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!hash_equals($csrf, (string)($_POST['csrf'] ?? ''))) {
        $errs[] = '页面过期，刷新后再试';
    } else {
        $act = $_POST['act'] ?? '';

        if ($act === 'genkey') {
            $new = bin2hex(random_bytes(32));
            try {
                encpg_set('enc_key', $new);
                $msg = '已生成新密钥。注意：之前的加密照片需要旧密钥才能解密，换钥前先确认旧照片已不用或能重传。';
            } catch (Exception $e) { $errs[] = '保存失败：' . $e->getMessage(); }
        }

        if ($act === 'save_gh') {
            try {
                $pat = trim((string)($_POST['gh_pat'] ?? ''));
                $owner = preg_replace('/[^A-Za-z0-9_.\-]/', '', trim((string)($_POST['gh_owner'] ?? 'cfy2012'))) ?: 'cfy2012';
                $repo  = preg_replace('/[^A-Za-z0-9_.\-]/', '', trim((string)($_POST['gh_repo'] ?? 'memory-yearbook-photos'))) ?: 'memory-yearbook-photos';
                $branch = preg_replace('/[^A-Za-z0-9_.\-\/]/', '', trim((string)($_POST['gh_branch'] ?? 'main'))) ?: 'main';
                $musicRepo = preg_replace('/[^A-Za-z0-9_.\-]/', '', trim((string)($_POST['gh_music_repo'] ?? 'memory-yearbook-music'))) ?: 'memory-yearbook-music';
                if ($pat !== '') {
                    if (!preg_match('/^[A-Za-z0-9_\-]+$/', $pat) || strlen($pat) < 20) throw new Exception('Token 格式不对');
                    gh_save_setting('gh_pat', $pat);
                }
                gh_save_setting('gh_owner', $owner);
                gh_save_setting('gh_repo', $repo);
                gh_save_setting('gh_branch', $branch);
                gh_save_setting('gh_music_repo', $musicRepo);
                list($tok, $tmsg) = gh_test();
                if ($tok) $msg = 'GitHub 自动上传已启用：' . $tmsg;
                else $errs[] = '已保存，但测试未通过：' . $tmsg;
            } catch (Exception $e) { $errs[] = '保存失败：' . $e->getMessage(); }
        }

        if ($act === 'clear_gh') {
            try {
                gh_save_setting('gh_pat', '');
                $msg = '已关闭 GitHub 自动上传（之后上传照片/音乐会报错，不会存本机）。';
            } catch (Exception $e) { $errs[] = '操作失败：' . $e->getMessage(); }
        }

        if ($act === 'migrate_local') {
            if (!gh_ready()) $errs[] = '还没配置 GitHub Token';
            elseif (!preg_match('/^[0-9a-f]{64}$/', setting('enc_key', ''))) $errs[] = '还没生成相册加密密钥';
            else {
                try {
                    $pdo = getDB();
                    $rows = $pdo->query("SELECT id, url FROM photos WHERE url LIKE 'uploads/%' ORDER BY id ASC LIMIT 5")->fetchAll();
                    $okN = 0; $failN = 0; $lastErr = '';
                    foreach ($rows as $row) {
                        $rel = str_replace('\\', '/', (string)$row['url']);
                        $file = __DIR__ . '/' . ltrim($rel, '/');
                        if (strpos($rel, '..') !== false || !is_file($file)) { $failN++; $lastErr = '找不到文件 ' . $rel; continue; }
                        $ext = strtolower(pathinfo($file, PATHINFO_EXTENSION));
                        $plain = @file_get_contents($file);
                        if ($plain === false) { $failN++; continue; }
                        list($gok, $gurl, $gerr) = gh_upload_photo($plain, $ext, setting('enc_key', ''));
                        if (!$gok) { $failN++; $lastErr = $gerr; continue; }
                        $pdo->prepare('UPDATE photos SET url=? WHERE id=?')->execute([$gurl, (int)$row['id']]);
                        $okN++;
                    }
                    $left = (int)$pdo->query("SELECT COUNT(*) FROM photos WHERE url LIKE 'uploads/%'")->fetchColumn();
                    $msg = '已迁移 ' . $okN . ' 张到 GitHub' . ($failN ? '，失败 ' . $failN . ' 张（' . $lastErr . '）' : '') . '，还剩 ' . $left . ' 张本机照片' . ($left > 0 ? '，再点一次继续' : '。');
                } catch (Exception $e) { $errs[] = '迁移失败：' . $e->getMessage(); }
            }
        }

        if ($act === 'migrate_gzh') {
            if (!gh_ready()) $errs[] = '还没配置 GitHub Token';
            else {
                try {
                    $pdo = getDB();
                    try { $pdo->exec("ALTER TABLE `gzh_images` ADD COLUMN `remote` VARCHAR(500) DEFAULT NULL"); } catch (Exception $e) {}
                    $rows = $pdo->query("SELECT id, aid, name, data FROM gzh_images WHERE LENGTH(data) > 0 ORDER BY LENGTH(data) DESC LIMIT 5")->fetchAll();
                    $okN = 0; $failN = 0; $lastErr = '';
                    foreach ($rows as $row) {
                        $data = $row['data'];
                        if ($data === '' || $data === false) continue;
                        list($gok, $gurl, $gerr) = gh_upload_gzh_image((string)$row['aid'], (string)$row['name'], $data);
                        if (!$gok) { $failN++; $lastErr = $gerr; continue; }
                        $pdo->prepare('UPDATE gzh_images SET remote=?, data=\'\' WHERE id=?')->execute([$gurl, (int)$row['id']]);
                        $okN++;
                    }
                    $left = (int)$pdo->query("SELECT COUNT(*) FROM gzh_images WHERE LENGTH(data) > 0")->fetchColumn();
                    $msg = '公众号图片已迁移 ' . $okN . ' 张到 GitHub' . ($failN ? '，失败 ' . $failN . ' 张（' . $lastErr . '）' : '') . '，还剩 ' . $left . ' 张在数据库' . ($left > 0 ? '，再点一次继续' : '。');
                    if ($left === 0 && $okN > 0) {
                        try { $pdo->query('OPTIMIZE TABLE gzh_images')->fetchAll(); $msg .= ' 已执行 OPTIMIZE 回收空间，数据库占用会明显下降。'; }
                        catch (Exception $e) { $msg .= ' 记得在 phpMyAdmin 手动执行 OPTIMIZE TABLE gzh_images; 回收空间。'; }
                    }
                } catch (Exception $e) { $errs[] = '迁移失败：' . $e->getMessage(); }
            }
        }

        if ($act === 'test_gh') {
            list($tok, $tmsg) = gh_test();
            if ($tok) $msg = $tmsg; else $errs[] = $tmsg;
        }

        if ($act === 'bulk') {
            $lines = preg_split('/\r\n|\r|\n/', (string)($_POST['lines'] ?? ''));
            $ok = 0; $dup = 0;
            try {
                $pdo = getDB();
                $sort = (int)$pdo->query('SELECT COALESCE(MAX(sort_order),0) FROM photos')->fetchColumn();
                $chk = $pdo->prepare('SELECT id FROM photos WHERE url = ? LIMIT 1');
                foreach ($lines as $ln) {
                    $ln = trim($ln);
                    if ($ln === '') continue;
                    $ln = str_replace('｜', '|', $ln);
                    $parts = array_map('trim', explode('|', $ln));
                    $url   = $parts[0] ?? '';
                    $title = $parts[1] ?? '';
                    $date  = $parts[2] ?? '';
                    if (!preg_match('#^enc\.php\?u=[A-Za-z0-9%._~\-]+$#', $url) && !preg_match('#^https?://#i', $url)) {
                        $errs[] = '地址不对，跳过：' . mb_substr($ln, 0, 50);
                        continue;
                    }
                    if ($title === '') $title = '班级照片';
                    $title = mb_substr($title, 0, 100);
                    if (!preg_match('/^\d{4}(-\d{2}-\d{2})?$/', $date)) $date = date('Y-m-d');
                    $chk->execute([$url]);
                    if ($chk->fetchColumn()) { $dup++; continue; }
                    $sort++;
                    try {
                        $pdo->prepare('INSERT INTO `photos` (url,title,date,sort_order,uploader,approved) VALUES (?,?,?,?,?,1)')
                            ->execute([$url, $title, $date, $sort, '']);
                    } catch (Exception $e) {
                        $pdo->prepare('INSERT INTO `photos` (url,title,date) VALUES (?,?,?)')->execute([$url, $title, $date]);
                    }
                    $ok++;
                }
                $msg = '导入完成：新增 ' . $ok . ' 张' . ($dup ? '，重复跳过 ' . $dup . ' 张' : '') . '。';
                if ($ok) $msg .= '去前台相册或后台「相册」看看。';
            } catch (Exception $e) {
                $errs[] = '数据库错误：' . $e->getMessage();
            }
        }
    }
}

$key = setting('enc_key', '');
$gh = gh_config();
$hasGhPat = $gh['pat'] !== '';
$ghMasked = $hasGhPat ? (strlen($gh['pat']) > 8 ? '••••••••' . substr($gh['pat'], -4) : '已保存') : '';
$localUploadCount = 0;
try { $localUploadCount = (int)getDB()->query("SELECT COUNT(*) FROM photos WHERE url LIKE 'uploads/%'")->fetchColumn(); } catch (Exception $e) {}
$gzhLocalCount = 0;
try { $gzhLocalCount = (int)getDB()->query("SELECT COUNT(*) FROM gzh_images WHERE LENGTH(data) > 0")->fetchColumn(); } catch (Exception $e) {}
$encCount = 0;
$plainCount = 0;
try {
    $encCount   = (int)getDB()->query("SELECT COUNT(*) FROM photos WHERE url LIKE 'enc.php%'")->fetchColumn();
    $plainCount = (int)getDB()->query("SELECT COUNT(*) FROM photos WHERE url NOT LIKE 'enc.php%' OR url IS NULL")->fetchColumn();
} catch (Exception $e) {}
?>
<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>加密相册 · 管理</title>
<style>
  body{background:#0a0a1a;color:#e2e8f0;font-family:"Microsoft YaHei",system-ui,sans-serif;margin:0;padding:34px 16px 80px;line-height:1.7}
  .wrap{max-width:820px;margin:0 auto}
  h1{font-size:22px;margin:0 0 4px}
  .sub{color:#8892b0;font-size:13px;margin-bottom:22px}
  .card{background:rgba(26,26,46,.85);border:1px solid rgba(99,102,241,.25);border-radius:14px;padding:18px 20px;margin-bottom:18px}
  h2{font-size:15px;margin:0 0 10px;color:#a5b4fc}
  .mini{color:#8892b0;font-size:12.5px;line-height:1.9}
  code,.key{font-family:Consolas,monospace;font-size:13px;word-break:break-all;background:#12122a;border:1px solid #2a2a4a;border-radius:8px;padding:8px 10px;display:block;color:#c7d2fe}
  textarea{width:100%;box-sizing:border-box;min-height:150px;background:#12122a;border:1px solid #2a2a4a;border-radius:10px;color:#e2e8f0;padding:10px 12px;font-family:Consolas,monospace;font-size:12.5px}
  button{background:linear-gradient(135deg,#6366f1,#8b5cf6);color:#fff;border:0;border-radius:9px;padding:9px 18px;font-size:14px;cursor:pointer;margin-top:10px}
  button.gray{background:#2a2a4a}
  .ok{background:rgba(16,185,129,.15);color:#34d399;padding:10px 14px;border-radius:10px;margin-bottom:14px;font-size:13.5px}
  .err{background:rgba(239,68,68,.15);color:#f87171;padding:10px 14px;border-radius:10px;margin-bottom:14px;font-size:13px}
  ol{margin:8px 0 0;padding-left:20px;color:#a9b3cc;font-size:13px}
  a{color:#8b8bff}
</style>
</head>
<body>
<div class="wrap">
  <h1>加密相册 · 管理</h1>
  <div class="sub">照片压缩+加密后传到 GitHub 公开仓库，这里只负责解密显示和导入外链 · 当前：<?= (int)$encCount ?> 张加密外链，<?= (int)$plainCount ?> 张普通照片 · <a href="admin.php">← 回管理后台</a> · <a href="gzh.php">班级公众号</a></div>

  <?php if ($msg): ?><div class="ok"><?= htmlspecialchars($msg, ENT_QUOTES, 'UTF-8') ?></div><?php endif; ?>
  <?php foreach ($errs as $e): ?><div class="err"><?= htmlspecialchars($e, ENT_QUOTES, 'UTF-8') ?></div><?php endforeach; ?>

  <div class="card">
    <h2>① 加密密钥（本地工具要用）</h2>
    <?php if (preg_match('/^[0-9a-f]{64}$/', $key)): ?>
      <div class="key" id="keyBox"><?= htmlspecialchars($key, ENT_QUOTES, 'UTF-8') ?></div>
      <button class="gray" type="button" onclick="navigator.clipboard.writeText(document.getElementById('keyBox').textContent).then(function(){this.textContent='已复制'}.bind(this))">复制密钥</button>
      <form method="post" style="display:inline" onsubmit="return confirm('确定要换新密钥？换掉后，之前用旧密钥加密的照片会解密失败（除非重新加密上传）。')">
        <input type="hidden" name="csrf" value="<?= htmlspecialchars($csrf, ENT_QUOTES, 'UTF-8') ?>">
        <input type="hidden" name="act" value="genkey">
        <button class="gray" type="submit">重新生成密钥</button>
      </form>
    <?php else: ?>
      <div class="mini">还没有密钥。第一次用点下面的按钮生成（生成后复制去给本地工具）。</div>
      <form method="post">
        <input type="hidden" name="csrf" value="<?= htmlspecialchars($csrf, ENT_QUOTES, 'UTF-8') ?>">
        <input type="hidden" name="act" value="genkey">
        <button type="submit">生成密钥</button>
      </form>
    <?php endif; ?>
    <div class="mini">密钥相当于相册照片的“钥匙”：GitHub 仓库里只有加密文件，拿到文件也看不到图；网站用这把钥匙在服务器端解密后再发给浏览器。别把密钥发别人。</div>
  </div>

  <div class="card">
    <h2>② GitHub 自动上传（同学在前台上传照片直接加密进仓库）</h2>
    <div class="mini">
      配置后，前台「上传照片」会由服务器把图片<b>加密</b>并提交到 GitHub 照片仓库，数据库只存一行 <code style="display:inline;padding:2px 6px">enc.php?u=…</code> 外链（约一百字节，不放图片本身），<b>图片完全不占主机空间和数据库空间</b>。没配 Token 时上传会直接报错，不会偷偷存本机。<br>
      Token 建议用 GitHub Fine-grained PAT：勾选照片仓库 <b><?= htmlspecialchars($gh['owner'] . '/' . $gh['repo'], ENT_QUOTES, 'UTF-8') ?></b>、音乐仓库 <b><?= htmlspecialchars($gh['owner'] . '/' . $gh['music_repo'], ENT_QUOTES, 'UTF-8') ?></b> 和公众号图片仓库 <b><?= htmlspecialchars($gh['owner'] . '/' . $gh['gzh_repo'], ENT_QUOTES, 'UTF-8') ?></b>，权限给 <b>Contents: Read and write</b> 即可（经典 Token 带 repo 权限也行）。Token 只存在服务器数据库 settings 表里，不会下发到浏览器。<br>
      配好后：前台传照片 → 加密进照片仓库；后台传背景音乐 → 明文进音乐仓库（走 jsDelivr 直链播放）。两边都不占主机 100MB 空间。
    </div>
    <div class="mini" style="margin:8px 0">当前状态：<?php if ($hasGhPat): ?><b style="color:#34d399">已配置 Token <?= htmlspecialchars($ghMasked, ENT_QUOTES, 'UTF-8') ?></b>（<?= htmlspecialchars($gh['owner'] . '/' . $gh['repo'] . ' @ ' . $gh['branch'], ENT_QUOTES, 'UTF-8') ?>）· <?= preg_match('/^[0-9a-f]{64}$/', $key) ? '密钥已生成' : '<span style="color:#f87171">还没生成加密密钥，上传会报错</span>' ?><?php else: ?><span style="color:#fbbf24">未配置（上传会报错，不再存本机）</span><?php endif; ?></div>
    <form method="post" autocomplete="off">
      <input type="hidden" name="csrf" value="<?= htmlspecialchars($csrf, ENT_QUOTES, 'UTF-8') ?>">
      <input type="hidden" name="act" value="save_gh">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px">
        <input type="password" name="gh_pat" placeholder="<?= $hasGhPat ? '留空则不修改已保存的 Token' : '粘贴 GitHub Token（ghp_… 或 github_pat_…）' ?>" style="background:#12122a;border:1px solid #2a2a4a;border-radius:8px;color:#e2e8f0;padding:9px 10px;font-size:13px;grid-column:1/-1">
        <input type="text" name="gh_owner" value="<?= htmlspecialchars($gh['owner'], ENT_QUOTES, 'UTF-8') ?>" placeholder="owner" style="background:#12122a;border:1px solid #2a2a4a;border-radius:8px;color:#e2e8f0;padding:9px 10px;font-size:13px">
        <input type="text" name="gh_repo" value="<?= htmlspecialchars($gh['repo'], ENT_QUOTES, 'UTF-8') ?>" placeholder="repo" style="background:#12122a;border:1px solid #2a2a4a;border-radius:8px;color:#e2e8f0;padding:9px 10px;font-size:13px">
        <input type="text" name="gh_branch" value="<?= htmlspecialchars($gh['branch'], ENT_QUOTES, 'UTF-8') ?>" placeholder="branch" style="background:#12122a;border:1px solid #2a2a4a;border-radius:8px;color:#e2e8f0;padding:9px 10px;font-size:13px">
        <input type="text" name="gh_music_repo" value="<?= htmlspecialchars($gh['music_repo'], ENT_QUOTES, 'UTF-8') ?>" placeholder="音乐仓库名" style="background:#12122a;border:1px solid #2a2a4a;border-radius:8px;color:#e2e8f0;padding:9px 10px;font-size:13px">
      </div>
      <button type="submit">保存并测试连接</button>
      <?php if ($hasGhPat): ?>
      <button class="gray" type="submit" name="act" value="test_gh" formnovalidate>测试连接</button>
      <button class="gray" type="submit" name="act" value="clear_gh" onclick="return confirm('确定关闭 GitHub 自动上传？')">关闭自动上传</button>
      <?php endif; ?>
    </form>
    <?php if ($localUploadCount > 0): ?>
    <form method="post" style="margin-top:10px">
      <input type="hidden" name="csrf" value="<?= htmlspecialchars($csrf, ENT_QUOTES, 'UTF-8') ?>">
      <input type="hidden" name="act" value="migrate_local">
      <button type="submit" style="background:linear-gradient(135deg,#0ea5e9,#6366f1)">把本机 photos 里的 <?= (int)$localUploadCount ?> 张旧照片迁移到 GitHub（每批 5 张）</button>
    </form>
    <?php endif; ?>
    <?php if ($gzhLocalCount > 0): ?>
    <form method="post" style="margin-top:10px">
      <input type="hidden" name="csrf" value="<?= htmlspecialchars($csrf, ENT_QUOTES, 'UTF-8') ?>">
      <input type="hidden" name="act" value="migrate_gzh">
      <button type="submit" style="background:linear-gradient(135deg,#f59e0b,#ef4444)">把公众号文章图片 <?= (int)$gzhLocalCount ?> 张迁到 GitHub，释放数据库空间（每批 5 张）</button>
    </form>
    <div class="mini" style="margin-top:6px">公众号图片是数据库占用的大头（约 60MB）。这里从大到小每批迁 5 张到 <code style="display:inline;padding:2px 6px">memory-yearbook-gzh-images</code>，迁完自动 OPTIMIZE 回收空间；文章链接不变，<code style="display:inline;padding:2px 6px">gzh_img.php</code> 会自动改从 GitHub 取图。</div>
    <?php endif; ?>
  </div>

  <div class="card">
    <h2>④ 批量导入加密相册外链</h2>
    <div class="mini">用本地工具 <code style="display:inline;padding:2px 6px">G:\website\memory2026\tools\加密照片.bat</code> 生成「加密输出\相册外链.txt」后，把那文件的内容整段粘进来提交。每行格式：<code style="display:inline;padding:2px 6px">enc.php?u=… | 标题 | 日期</code>（标题、日期可省）。</div>
    <form method="post">
      <input type="hidden" name="csrf" value="<?= htmlspecialchars($csrf, ENT_QUOTES, 'UTF-8') ?>">
      <input type="hidden" name="act" value="bulk">
      <textarea name="lines" placeholder="enc.php?u=https%3A%2F%2Fgcore.jsdelivr.net%2Fgh%2Fuser%2Frepo%40main%2Fp_xxx.bin | 运动会合影 | 2026-10-01"></textarea>
      <button type="submit">批量导入</button>
    </form>
  </div>

  <div class="card">
    <h2>⑤ 完整流程备忘</h2>
    <ol>
      <li>上传压缩+加密工具生成的 <b>.bin</b> 文件到 GitHub 公开仓库（如 memory2026-photos，分支 main，放仓库根目录）。</li>
      <li>等 1~2 分钟（jsDelivr 有缓存同步），在本页 ② 粘贴外链清单 → 批量导入。</li>
      <li>前台相册刷新即可看到；图片实际从 GitHub 经 jsDelivr 取回、由服务器解密输出，不占网站空间。</li>
    </ol>
  </div>
</div>
</body>
</html>