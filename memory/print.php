<?php
/**
 * 打印纪念册（独立白底打印页，浏览器「打印 / 另存为 PDF」）
 */
require_once __DIR__ . '/config.php';
require_once __DIR__ . '/gzh_lib.php';

if (empty($_SESSION['gate_passed'])) {
    header('Location: index.php');
    exit;
}

$pdo = getDB();
function h($s) { return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8'); }
function qrows($pdo, $sql) { try { return $pdo->query($sql)->fetchAll(); } catch (Exception $e) { return []; } }

$title   = setting('site_title', '我们的四年');
$secList = isset($_GET['sec']) ? array_filter(array_map('trim', explode(',', (string)$_GET['sec']))) : null;
function want($k) { global $secList; return $secList === null || in_array($k, $secList, true); }
$classmates = qrows($pdo, 'SELECT * FROM classmates WHERE status <> 0 ORDER BY sort_order, id');
$teachers   = qrows($pdo, 'SELECT * FROM teachers WHERE status <> 0 ORDER BY sort_order, id');
$photos     = qrows($pdo, 'SELECT id,title,date,url FROM photos ORDER BY sort_order, id');
$messages   = qrows($pdo, 'SELECT author,content,role FROM messages ORDER BY sort_order, id');
$gzh        = function_exists('gzh_list') ? gzh_list(60) : [];
$gzhNick    = function_exists('gzh_nickname') ? gzh_nickname() : '班主任公众号';

/* 照片地址：enc.php 相对路径改成绝对，打印页里也能解密出来 */
$scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
$host   = $_SERVER['HTTP_HOST'] ?? 'localhost';
$dir    = rtrim(dirname($_SERVER['SCRIPT_NAME'] ?? '/'), '/\\');
$base   = $scheme . '://' . $host . $dir . '/';
function abs_url($base, $u) {
    if (!$u) return '';
    if (preg_match('#^https?://#i', $u)) return $u;
    return $base . ltrim($u, '/');
}
?>
<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title><?= h($title) ?> · 打印版</title>
<style>
  *{box-sizing:border-box}
  html,body{margin:0;padding:0;background:#f2f3f7;color:#1a1c24;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif}
  .bar{position:sticky;top:0;z-index:10;display:flex;gap:10px;align-items:center;justify-content:space-between;
    padding:12px 20px;background:#fff;border-bottom:1px solid #e3e5ec}
  .bar .t{font-weight:600;font-size:14px}
  .bar button{border:0;border-radius:8px;padding:9px 18px;font-size:14px;cursor:pointer;background:#5a5ce0;color:#fff}
  .bar button.ghost{background:#eceef5;color:#333}
  .page{max-width:860px;margin:22px auto;background:#fff;padding:46px 52px 60px;border-radius:8px;box-shadow:0 4px 24px rgba(0,0,0,.06)}
  h1{font-size:28px;text-align:center;margin:0 0 6px;letter-spacing:2px}
  .sub{text-align:center;color:#777;font-size:12.5px;margin-bottom:34px}
  h2{font-size:19px;margin:36px 0 16px;padding-bottom:8px;border-bottom:2px solid #222;letter-spacing:1px}
  h3{font-size:15px;margin:0 0 6px}
  .row{display:flex;gap:14px;align-items:flex-start;padding:12px 0;border-bottom:1px dashed #d9dce6;break-inside:avoid}
  .row .tag{flex:0 0 auto;font-size:11px;padding:2px 8px;border:1px solid #bbb;border-radius:20px;color:#555;margin-top:2px}
  .row .main{flex:1;min-width:0}
  .row .meta{color:#666;font-size:12.5px;line-height:1.7}
  .row p{margin:4px 0 0;font-size:13.5px;line-height:1.8;color:#333}
  .roster{display:grid;grid-template-columns:repeat(3,1fr);gap:16px 20px}
  .stu{break-inside:avoid;padding:10px 0;border-bottom:1px dashed #e0e2ea}
  .stu b{font-size:14.5px}
  .stu .m{color:#666;font-size:12px;line-height:1.65;margin-top:3px;white-space:pre-wrap}
  .photos{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
  .ph{break-inside:avoid}
  .ph img{width:100%;height:auto;display:block;border-radius:4px;background:#eee}
  .ph .c{font-size:11px;color:#666;margin-top:4px;text-align:center}
  .empty{color:#888;font-size:13px}
  .note{color:#777;font-size:12px;margin:-8px 0 12px}
  @media print{
    @page{size:A4;margin:14mm 14mm 16mm}
    html,body{background:#fff}
    .bar{display:none!important}
    .page{max-width:none;margin:0;padding:0;box-shadow:none;border-radius:0}
    h2{break-after:avoid}
    .row,.stu,.ph{break-inside:avoid}
    a{color:inherit;text-decoration:none}
  }
</style>
</head>
<body>
<div class="bar">
  <div class="t"><?= h($title) ?> · 打印版</div>
  <div>
    <button class="ghost" onclick="window.close()">关闭</button>
    <button onclick="window.print()">打印 / 保存为 PDF</button>
  </div>
</div>

<div class="page">
  <h1><?= h($title) ?></h1>
  <div class="sub">班级纪念册 · 打印版</div>

  <?php if (want('messages') && $messages): ?>
  <h2>寄语</h2>
  <?php foreach ($messages as $m): ?>
    <div class="row">
      <?php if (!empty($m['role'])): ?><span class="tag"><?= h($m['role']) ?></span><?php endif; ?>
      <div class="main">
        <h3><?= h($m['author']) ?></h3>
        <p><?= nl2br(h($m['content'])) ?></p>
      </div>
    </div>
  <?php endforeach; ?>
  <?php endif; ?>

  <?php if (want('teachers') && $teachers): ?>
  <h2>老师 · <?= count($teachers) ?> 位</h2>
  <div class="roster">
    <?php foreach ($teachers as $t): ?>
    <div class="stu">
      <b><?= h($t['name']) ?></b>
      <div class="m"><?= h(trim((string)$t['subject'] . ' ' . (string)$t['title'])) ?><?= !empty($t['motto']) ? "\n" . h($t['motto']) : '' ?></div>
    </div>
    <?php endforeach; ?>
  </div>
  <?php endif; ?>

  <?php if (want('classmates')): ?>
  <h2>同班同学 · <?= count($classmates) ?> 人</h2>
  <div class="roster">
    <?php foreach ($classmates as $c): ?>
    <div class="stu">
      <b><?= h($c['name']) ?><?= !empty($c['role']) ? ' <span style="font-weight:400;color:#666;font-size:12px">' . h($c['role']) . '</span>' : '' ?></b>
      <div class="m"><?php
        $bits = [];
        if (!empty($c['motto'])) $bits[] = $c['motto'];
        if (!empty($c['zodiac'])) $bits[] = '星座：' . $c['zodiac'];
        if (!empty($c['location'])) $bits[] = '现居：' . $c['location'];
        echo h(implode("\n", $bits));
      ?></div>
    </div>
    <?php endforeach; ?>
  </div>
  <?php endif; ?>

  <?php if (want('photos')): ?>
  <h2>班级相册 · <?= count($photos) ?> 张</h2>
  <?php if ($photos): ?>
  <div class="photos">
    <?php foreach ($photos as $p): ?>
    <div class="ph">
      <img src="<?= h(abs_url($base, $p['url'])) ?>" alt="<?= h($p['title']) ?>">
      <div class="c"><?= h($p['title']) ?><?= !empty($p['date']) ? ' · ' . h($p['date']) : '' ?></div>
    </div>
    <?php endforeach; ?>
  </div>
  <?php else: ?><div class="empty">还没有照片</div><?php endif; ?>
  <?php endif; ?>

  <?php if (want('gzh')): ?>
  <h2>回忆录 · 班主任公众号文章</h2>
  <?php if ($gzh): ?>
  <div class="note">共 <?= count($gzh) ?> 篇，来源：班主任公众号「<?= h($gzhNick) ?>」</div>
  <?php foreach ($gzh as $a): ?>
    <div class="row">
      <div class="main">
        <h3><?= h($a['title']) ?></h3>
        <div class="meta"><?= h($a['publish_text']) ?> · <?= h($a['author'] ?: $gzhNick) ?> 写 · 来源：班主任公众号「<?= h($gzhNick) ?>」</div>
        <?php if (!empty($a['digest'])): ?><p><?= h($a['digest']) ?></p><?php endif; ?>
      </div>
    </div>
  <?php endforeach; ?>
  <?php else: ?><div class="empty">公众号还没有文章</div><?php endif; ?>
  <?php endif; ?>
</div>

<script>
  // 等图片都加载完再自动弹出打印（最多等 6 秒）
  (function () {
    var printed = false;
    function go() { if (printed) return; printed = true; setTimeout(function () { window.print(); }, 500); }
    var imgs = Array.prototype.slice.call(document.images);
    var left = imgs.length;
    if (!left) { go(); return; }
    var timer = setTimeout(go, 6000);
    imgs.forEach(function (im) {
      if (im.complete) { if (--left <= 0) { clearTimeout(timer); go(); } }
      else {
        im.addEventListener('load', function () { if (--left <= 0) { clearTimeout(timer); go(); } });
        im.addEventListener('error', function () { if (--left <= 0) { clearTimeout(timer); go(); } });
      }
    });
  })();
</script>
</body>
</html>