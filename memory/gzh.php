<?php
/**
 * 班级公众号 —— 把老师公众号的文章搬到纪念册里
 */
require_once __DIR__ . '/config.php';
require_once __DIR__ . '/gzh_lib.php';

$isAdmin = !empty($_SESSION['is_admin']);

if (empty($_SESSION['gate_passed'])) {
    header('Location: index.php');
    exit;
}

/* ---------------- AJAX ---------------- */
$ajax = $_GET['ajax'] ?? '';
if ($ajax !== '') {
    header('Content-Type: application/json; charset=utf-8');

    if ($ajax === 'detail') {
        $aid = preg_replace('/[^a-f0-9]/', '', $_GET['aid'] ?? '');
        $row = gzh_one($aid);
        if (!$row) { http_response_code(404); json_out(['ok' => false, 'error' => '文章不存在']); }
        json_out(['ok' => true, 'article' => $row]);
    }

    if ($ajax === 'list') {
        json_out(['ok' => true, 'nick' => gzh_nickname(), 'articles' => gzh_list(60)]);
    }

    if (!$isAdmin) { http_response_code(403); json_out(['ok' => false, 'error' => '需要管理员']); }
    if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(16));
    $csrf = $_POST['csrf'] ?? ($_GET['csrf'] ?? '');
    if (!hash_equals($_SESSION['csrf'], (string)$csrf)) { http_response_code(403); json_out(['ok' => false, 'error' => '页面过期，刷新一下']); }

    if ($ajax === 'sync') {
        $res = gzh_sync([], 3);
        gzh_set_setting('last_time', date('Y-m-d H:i:s'));
        gzh_set_setting('last_new', (string)($res['new'] ?? 0));
        json_out($res);
    }

    if ($ajax === 'add') {
        @set_time_limit(0);
        @ignore_user_abort(true);
        $urls = preg_split('/[\r\n]+/', (string)($_POST['urls'] ?? ''));
        $ok = 0; $fail = [];
        foreach ($urls as $u) {
            $u = trim($u);
            if ($u === '') continue;
            $r = gzh_fetch($u);
            if ($r['ok']) $ok++; else $fail[] = (!empty($r['title']) ? $r['title'] . '：' : '') . $r['error'];
        }
        json_out(['ok' => true, 'saved' => $ok, 'errors' => $fail]);
    }

    if ($ajax === 'delete') {
        json_out(['ok' => gzh_remove($_POST['aid'] ?? '')]);
    }

    if ($ajax === 'img2db') {
        @set_time_limit(0);
        @ignore_user_abort(true);
        json_out(gzh_img_migrate());
    }

    if ($ajax === 'config') {
        $feeds = preg_split('/[\r\n]+/', (string)($_POST['feeds'] ?? ''));
        $clean = [];
        foreach ($feeds as $f) {
            $f = trim($f);
            if ($f !== '' && stripos($f, 'http') === 0) $clean[] = $f;
        }
        gzh_set_setting('feeds', json_encode(array_values($clean), JSON_UNESCAPED_UNICODE));
        $nick = trim((string)($_POST['nickname'] ?? ''));
        if ($nick !== '') gzh_set_setting('nickname', mb_substr($nick, 0, 30));
        json_out(['ok' => true]);
    }

    json_out(['ok' => false, 'error' => '未知操作']);
}

/* ---------------- 页面数据 ---------------- */
if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(16));
$csrf     = $_SESSION['csrf'];
$nick     = gzh_nickname();
$articles = gzh_list(60);
$feeds    = gzh_feeds();
$token    = gzh_token();
$lastTime = gzh_setting('last_time', '');
$lastNew  = gzh_setting('last_new', '');
$legacy   = gzh_img_legacy_dirs();
$scheme   = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
$host     = $_SERVER['HTTP_HOST'] ?? 'localhost';
$cronUrl  = $scheme . '://' . $host . dirname($_SERVER['SCRIPT_NAME'] ?? '/') . '/gzh_cron.php?token=' . urlencode($token);
$cronUrl  = str_replace('//gzh_cron', '/gzh_cron', $cronUrl);
?>
<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title><?= htmlspecialchars($nick, ENT_QUOTES, 'UTF-8') ?> · 纪念册</title>
<meta name="theme-color" content="#07070e">
<link rel="icon" href="assets/img/icon-192.png">
<link rel="stylesheet" href="assets/css/app.css?v=2.11">
<style>
  body{min-height:100vh}
  .gzh-wrap{max-width:1080px;margin:0 auto;padding:34px 20px 80px}
  .gzh-head{display:flex;align-items:center;gap:14px;margin-bottom:6px}
  .gzh-head .ic{width:46px;height:46px;border-radius:14px;background:var(--grad);display:flex;align-items:center;justify-content:center;color:#fff;flex:0 0 auto;box-shadow:var(--glow)}
  .gzh-head h1{font-family:var(--serif);font-size:26px;letter-spacing:.02em;margin:0}
  .gzh-head .sub{color:var(--dim);font-size:12.5px;margin-top:2px;letter-spacing:.06em}
  .gzh-head .spacer{flex:1}
  .gzh-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:18px;margin-top:24px}
  .gzh-card{cursor:pointer;overflow:hidden;padding:0;display:flex;flex-direction:column}
  .gzh-card .thumb{width:100%;aspect-ratio:16/9;object-fit:cover;display:block;background:var(--surface-2)}
  .gzh-card .thumb.empty{display:flex;align-items:center;justify-content:center;color:var(--dim-2);font-size:30px;background:var(--surface-2)}
  .gzh-card .cbody{padding:15px 16px 17px;display:flex;flex-direction:column;gap:8px;flex:1}
  .gzh-card h3{font-size:15.5px;line-height:1.5;font-weight:600;margin:0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
  .gzh-card .dg{font-size:12.5px;line-height:1.65;color:var(--dim);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;min-height:0}
  .gzh-card .cm{display:flex;align-items:center;gap:8px;font-size:11.5px;color:var(--dim-2);margin-top:auto;flex-wrap:wrap}
  .gzh-empty{text-align:center;padding:80px 20px;color:var(--dim);line-height:2}
  .gzh-empty .big{font-size:42px;display:block;opacity:.5;margin-bottom:10px}
  .panel{margin-top:26px;padding:18px 20px}
  .panel h4{margin:0 0 12px;font-size:14px;letter-spacing:.04em;color:var(--brand-2)}
  .panel .row{display:flex;gap:9px;flex-wrap:wrap;align-items:center;margin-top:10px}
  .panel .urlbox{font-family:var(--mono);font-size:11.5px;color:var(--dim);word-break:break-all;background:var(--surface-2);padding:9px 12px;border-radius:10px;margin-top:10px;line-height:1.7}
  .panel .mini{font-size:12px;color:var(--dim-2);line-height:1.8;margin-top:8px}
  /* 阅读器 */
  .reader{position:fixed;inset:0;background:rgba(5,5,10,.92);backdrop-filter:blur(10px);z-index:120;display:none;flex-direction:column}
  .reader.on{display:flex}
  .reader-bar{display:flex;align-items:center;gap:12px;padding:14px 18px;border-bottom:1px solid var(--line)}
  .reader-bar .rt{flex:1;font-size:13.5px;color:var(--dim);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .reader-scroll{flex:1;overflow-y:auto;padding:26px 18px 90px}
  .paper{max-width:720px;margin:0 auto;background:#fff;color:#1f2430;border-radius:18px;padding:30px 28px 36px;box-shadow:var(--shadow-2)}
  .paper h1{font-family:var(--serif);font-size:23px;line-height:1.5;margin:0 0 12px;color:#141822}
  .paper .meta{font-size:12.5px;color:#8a90a2;margin-bottom:22px;display:flex;gap:12px;flex-wrap:wrap}
  .gzh-content{font-size:16px;line-height:1.9;word-break:break-word;overflow-wrap:anywhere}
  .gzh-content p{margin:0 0 15px}
  .gzh-content img{max-width:100%;height:auto;display:block;margin:14px auto;border-radius:6px}
  .gzh-content section{margin:0 0 12px}
  .gzh-content h1,.gzh-content h2,.gzh-content h3,.gzh-content h4{font-size:17px;line-height:1.55;margin:22px 0 10px;color:#141822}
  .gzh-content blockquote{margin:14px 0;padding:11px 15px;background:#f6f7fb;border-left:3px solid #7c6cff;color:#4a5162;font-size:15px;border-radius:6px}
  .gzh-content table{width:100%;border-collapse:collapse;font-size:14px;margin:14px 0}
  .gzh-content td,.gzh-content th{border:1px solid #e6e9f2;padding:7px 9px}
  .gzh-content a{color:#5a6cff;text-decoration:none;border-bottom:1px solid rgba(90,108,255,.35)}
  .paper .src{margin-top:26px;padding-top:16px;border-top:1px solid #edf0f7;display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:12.5px;color:#8a90a2}
  .paper .src a{color:#5a6cff;text-decoration:none}
  .toast{position:fixed;left:50%;bottom:34px;transform:translate(-50%,20px);background:#1a1a2e;border:1px solid var(--line-strong);
    color:var(--text);padding:11px 20px;border-radius:12px;font-size:13px;opacity:0;pointer-events:none;transition:.25s;z-index:200;max-width:82vw}
  .toast.on{opacity:1;transform:translate(-50%,0)}
  @media (max-width:640px){
    .gzh-wrap{padding:24px 14px 60px}
    .gzh-head h1{font-size:21px}
    .paper{padding:22px 18px 28px;border-radius:14px}
    .gzh-grid{grid-template-columns:1fr;gap:14px}
  }
</style>
</head>
<body>

<div class="gzh-wrap">
  <div class="gzh-head">
    <div class="ic"><i data-lucide="newspaper"></i></div>
    <div>
      <h1><?= htmlspecialchars($nick, ENT_QUOTES, 'UTF-8') ?></h1>
      <div class="sub">老师的公众号文章 · 已收录 <?= count($articles) ?> 篇<?= $lastTime ? ' · 上次同步 ' . htmlspecialchars($lastTime, ENT_QUOTES, 'UTF-8') : '' ?></div>
    </div>
    <div class="spacer"></div>
    <a class="btn sm ghost" href="index.php">‹ 回纪念册</a>
  </div>

  <?php if ($isAdmin): ?>
  <div class="card panel">
    <h4>同步设置（仅管理员可见）</h4>
    <div class="mini" style="margin:0 0 10px">同步对象：<b><?= htmlspecialchars($nick, ENT_QUOTES, 'UTF-8') ?></b>（微信号 LYTQWM19872012）· 只收这个号的文章，粘别的公众号链接会被拒绝。</div>
    <div class="row">
      <button class="btn sm primary" onclick="gzhSync()">立即同步</button>
      <button class="btn sm" onclick="toggle('addBox')">粘贴链接抓取</button>
      <button class="btn sm" onclick="toggle('feedBox')">RSS 源 / 定时任务</button>
    </div>

    <div id="addBox" style="display:none;margin-top:12px">
      <textarea class="textarea" id="addUrls" rows="5" placeholder="把公众号文章链接粘进来，一行一个，可以一次粘很多篇&#10;例如：https://mp.weixin.qq.com/s/oNuuXZCISENr0ysayFs7sQ"></textarea>
      <div class="row"><button class="btn sm primary" onclick="gzhAdd()">开始抓取</button></div>
      <div class="mini">怎么拿链接：电脑微信打开公众号，右键文章标题 →「复制链接地址」；手机微信打开文章 → 右上角「…」→「复制链接」。<br>图片会直接存进数据库（不占网站空间），篇数多的时候耐心等提示走完。</div>
    </div>

    <?php if ($legacy > 0): ?>
    <div class="mini" style="margin-top:12px;color:var(--brand-2)">
      检测到 <?= (int)$legacy ?> 篇的图片还放在网站目录（占 web 空间）：
      <button class="btn sm" style="margin-left:6px" onclick="gzhImg2Db()">搬进数据库</button>
    </div>
    <?php endif; ?>

    <div id="feedBox" style="display:none;margin-top:12px">
      <textarea class="textarea" id="feedUrls" rows="3" placeholder="每行一个 RSS 地址；留空就只靠手动粘贴链接"><?= htmlspecialchars(implode("\n", $feeds), ENT_QUOTES, 'UTF-8') ?></textarea>
      <div class="row"><button class="btn sm primary" onclick="gzhSaveFeed()">保存源</button></div>
      <div class="mini">定时任务地址（在主机面板「计划任务」里添加，每 10 分钟访问一次即可自动检查新文章）：</div>
      <div class="urlbox"><?= htmlspecialchars($cronUrl, ENT_QUOTES, 'UTF-8') ?></div>
      <div class="mini">主机没有计划任务功能的话，用 cron-job.org 这类免费定时服务，把这个地址填进去，间隔设 10~30 分钟。</div>
    </div>
  </div>
  <?php endif; ?>

  <?php if (!$articles): ?>
    <div class="gzh-empty">
      <span class="big">📰</span>
      还没有搬过来文章。<br>
      <?= $isAdmin ? '点上面的「立即同步」，或者「粘贴链接抓取」，把老师的文章放进来。' : '等管理员同步老师的公众号文章后，这里就能看了。' ?>
    </div>
  <?php else: ?>
    <div class="gzh-grid">
      <?php foreach ($articles as $a): ?>
        <div class="card hover gzh-card" onclick="gzhOpen('<?= htmlspecialchars($a['aid'], ENT_QUOTES, 'UTF-8') ?>')">
          <?php if (!empty($a['cover'])): ?>
            <img class="thumb" src="<?= htmlspecialchars($a['cover'], ENT_QUOTES, 'UTF-8') ?>" alt="" loading="lazy">
          <?php else: ?>
            <div class="thumb empty">📄</div>
          <?php endif; ?>
          <div class="cbody">
            <h3><?= htmlspecialchars($a['title'], ENT_QUOTES, 'UTF-8') ?></h3>
            <?php if (!empty($a['digest'])): ?>
              <div class="dg"><?= htmlspecialchars($a['digest'], ENT_QUOTES, 'UTF-8') ?></div>
            <?php endif; ?>
            <div class="cm">
              <span class="tag"><?= htmlspecialchars($a['author'] ?: $nick, ENT_QUOTES, 'UTF-8') ?></span>
              <span><?= htmlspecialchars($a['publish_text'], ENT_QUOTES, 'UTF-8') ?></span>
              <?php if ((int)$a['images'] > 0): ?><span>· <?= (int)$a['images'] ?> 图</span><?php endif; ?>
              <?php if ($isAdmin): ?>
                <span style="margin-left:auto">
                  <button class="btn sm" onclick="event.stopPropagation();gzhDel('<?= htmlspecialchars($a['aid'], ENT_QUOTES, 'UTF-8') ?>','<?= htmlspecialchars(addslashes($a['title']), ENT_QUOTES, 'UTF-8') ?>')">删除</button>
                </span>
              <?php endif; ?>
            </div>
          </div>
        </div>
      <?php endforeach; ?>
    </div>
  <?php endif; ?>
</div>

<div class="reader" id="reader">
  <div class="reader-bar">
    <button class="btn sm ghost" onclick="gzhClose()">‹ 返回</button>
    <div class="rt" id="readerTitle"></div>
  </div>
  <div class="reader-scroll" id="readerScroll"></div>
</div>

<div class="toast" id="toast"></div>

<script src="assets/lib/lucide.min.js"></script>
<script>
var CSRF = <?= json_encode($csrf) ?>;
var IS_ADMIN = <?= $isAdmin ? 'true' : 'false' ?>;

function toggle(id) {
  var el = document.getElementById(id);
  el.style.display = el.style.display === 'none' ? 'block' : 'none';
}
function toast(msg, ms) {
  var t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(t._tm);
  t._tm = setTimeout(function () { t.classList.remove('on'); }, ms || 2800);
}
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
  });
}

function gzhOpen(aid) {
  fetch('gzh.php?ajax=detail&aid=' + encodeURIComponent(aid))
    .then(function (r) { return r.json(); })
    .then(function (d) {
      if (!d.ok) { toast(d.error || '打不开'); return; }
      var a = d.article;
      document.getElementById('readerTitle').textContent = a.title;
      var html = '<div class="paper">';
      html += '<h1>' + esc(a.title) + '</h1>';
      html += '<div class="meta"><span>' + esc(a.author || '') + '</span><span>' + esc(a.publish_text || '') + '</span></div>';
      html += '<div class="gzh-content">' + (a.content || '<p style="color:#8a90a2">正文没抓到</p>') + '</div>';
      html += '<div class="src"><span>来源：' + esc(a.author) + ' 公众号</span><a href="' + esc(a.url) + '" target="_blank" rel="noopener">看原文 ↗</a></div>';
      html += '</div>';
      var box = document.getElementById('readerScroll');
      box.innerHTML = html;
      box.scrollTop = 0;
      document.getElementById('reader').classList.add('on');
      document.body.style.overflow = 'hidden';
      history.replaceState(null, '', 'gzh.php?aid=' + aid);
    })
    .catch(function () { toast('加载失败'); });
}
function gzhClose() {
  document.getElementById('reader').classList.remove('on');
  document.body.style.overflow = '';
  history.replaceState(null, '', 'gzh.php');
}

function post(url, data) {
  var body = new URLSearchParams(data);
  body.set('csrf', CSRF);
  return fetch(url, { method: 'POST', body: body }).then(function (r) { return r.json(); });
}

function gzhSync() {
  toast('同步中，可能要十几秒…', 8000);
  post('gzh.php?ajax=sync', {}).then(function (d) {
    if (!d.ok) { toast(d.error || '同步失败'); return; }
    var msg = '检查 ' + d.checked + ' 篇，新增 ' + d.new + ' 篇';
    if (d.errors && d.errors.length) msg += '；' + d.errors[0];
    toast(msg, 6000);
    if (d.new > 0) setTimeout(function () { location.reload(); }, 1400);
  }).catch(function () { toast('请求失败'); });
}

function gzhAdd() {
  var lines = document.getElementById('addUrls').value.split(/\r?\n/)
    .map(function (s) { return s.trim(); })
    .filter(function (s) { return s !== ''; });
  if (!lines.length) { toast('先粘贴链接'); return; }
  var ok = 0, errs = [], i = 0;
  function step() {
    if (i >= lines.length) {
      var msg = '成功 ' + ok + ' 篇';
      if (errs.length) msg += '，失败 ' + errs.length + '：' + errs[0];
      toast(msg, 8000);
      if (ok) setTimeout(function () { location.reload(); }, 1800);
      return;
    }
    var chunk = lines.slice(i, i + 2);
    i += chunk.length;
    toast('抓取中 ' + i + ' / ' + lines.length + '…（别关页面）', 60000);
    post('gzh.php?ajax=add', { urls: chunk.join('\n') }).then(function (d) {
      if (d && d.ok === false) { errs.push(d.error || '请求失败'); }
      else {
        ok += (d.saved || 0);
        if (d.errors && d.errors.length) errs = errs.concat(d.errors);
      }
      step();
    }).catch(function () { errs.push('请求失败'); step(); });
  }
  step();
}

function gzhImg2Db() {
  toast('正在把图片搬进数据库，可能要一会儿…', 120000);
  post('gzh.php?ajax=img2db', {}).then(function (d) {
    if (!d.ok) { toast(d.error || '迁移失败', 6000); return; }
    var msg = '已把 ' + d.moved + ' 张图片搬进数据库';
    if (d.error) msg += '（' + d.error + '）';
    toast(msg, 5000);
    setTimeout(function () { location.reload(); }, 1500);
  }).catch(function () { toast('请求失败'); });
}

function gzhSaveFeed() {
  post('gzh.php?ajax=config', { feeds: document.getElementById('feedUrls').value })
    .then(function (d) { toast(d.ok ? '已保存' : (d.error || '保存失败')); });
}

function gzhDel(aid, title) {
  if (!confirm('删除《' + title + '》？')) return;
  post('gzh.php?ajax=delete', { aid: aid }).then(function (d) {
    if (d.ok) location.reload(); else toast(d.error || '删除失败');
  });
}

(function () {
  var aid = new URLSearchParams(location.search).get('aid');
  if (aid) gzhOpen(aid);
  if (window.lucide) window.lucide.createIcons();
})();
</script>
</body>
</html>
