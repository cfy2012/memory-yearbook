<?php
require_once __DIR__ . '/config.php';

function s($k, $d = '') { return htmlspecialchars(setting($k, $d), ENT_QUOTES, 'UTF-8'); }

$siteTitle = setting('site_title', '我们的四年');
$siteYear  = setting('site_year', '2023 — 2027');
$siteQuote = setting('site_quote', '四年不长，够记住每个人的脸。');
$gradDate  = setting('graduation_date', '2027-04-01 09:00:00');
?>
<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title><?= s('site_title', '我们的四年') ?> · 班级纪念册</title>
<meta name="description" content="<?= s('site_quote', '四年不长，够记住每个人的脸。') ?>">
<meta name="theme-color" content="#07070e">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="纪念册">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<link rel="manifest" href="manifest.json">
<link rel="icon" href="assets/img/icon-192.png">
<link rel="apple-touch-icon" href="assets/img/apple-touch-icon.png">
<meta name="application-name" content="纪念册">
<meta name="mobile-web-app-capable" content="yes">
<link rel="stylesheet" href="assets/css/app.css?v=2.7">
</head>
<body>

<!-- 门禁 -->
<div class="gate" id="gate">
  <div class="gate-box card">
    <div class="gate-mark"><i data-lucide="graduation-cap"></i></div>
    <h1><?= s('site_title', '我们的四年') ?></h1>
    <div class="sub">Class Yearbook</div>
    <input class="input" id="gateName" placeholder="昵称（同学填自己名字，可留空）" autocomplete="username">
    <input class="input" id="gatePwd" type="password" placeholder="班级密码" autocomplete="current-password">
    <button class="btn primary" id="gateBtn">进入纪念册</button>
    <div class="gate-foot">只对班里人开放 · 请勿外传密码</div>
  </div>
</div>

<!-- 欢迎 -->
<div class="welcome hide" id="welcome">
  <div class="welcome-in">
    <div class="line" id="welcomeText">欢迎回班</div>
    <div class="sub"><?= s('site_year', '2023 — 2027') ?></div>
  </div>
</div>

<div class="anniv" id="anniv"></div>

<!-- 顶栏 -->
<header class="topbar">
  <div class="brand"><span class="dot"></span><span id="brandName">班级纪念册</span></div>
  <div class="spacer"></div>
  <div class="top-meta">
    <span class="live hide-sm"><i></i><span id="onlineCount">1</span> 人在线</span>
    <button class="icon-btn" id="searchBtn" title="搜索（Ctrl+K）"><i data-lucide="search"></i></button>
    <a class="icon-btn" href="gzh.php" data-view="gzh" title="班级公众号"><i data-lucide="newspaper"></i></a>
    <button class="icon-btn" id="shareBtn" title="分享这本册子"><i data-lucide="share-2"></i></button>
    <button class="icon-btn" id="installBtn" title="装到桌面"><i data-lucide="download"></i></button>
    <button class="icon-btn" id="themeBtn" title="切换主题"><i data-lucide="sun"></i></button>
    <button class="icon-btn" id="printBtn" title="打印 / 导出 PDF"><i data-lucide="printer"></i></button>
  </div>
</header>

<!-- 侧边章节 -->
<aside class="rail" id="rail"></aside>

<!-- 主内容 -->
<main class="main">
  <section class="view on" id="v-home"></section>
  <section class="view" id="v-gallery"></section>
  <section class="view" id="v-roster"></section>
  <section class="view" id="v-quotes"></section>
  <section class="view" id="v-memories"></section>
  <section class="view" id="v-stats"></section>
  <section class="view" id="v-interact"></section>
  <section class="view" id="v-chat"></section>
  <section class="view" id="v-gzh"></section>
</main>

<!-- 移动端底栏 -->
<nav class="tabbar" id="tabbar"></nav>

<!-- 播放器 -->
<div class="player">
  <div class="player-panel" id="playerPanel"></div>
  <button class="icon-btn player-fab" id="playerFab" title="背景音乐"><i data-lucide="music"></i></button>
</div>

<!-- 灯箱 -->
<div class="lightbox" id="lightbox">
  <img id="lbImg" alt="">
  <button class="lb-btn lb-close" id="lbClose"><i data-lucide="x"></i></button>
  <button class="lb-btn lb-prev" id="lbPrev"><i data-lucide="chevron-left"></i></button>
  <button class="lb-btn lb-next" id="lbNext"><i data-lucide="chevron-right"></i></button>
  <div class="lb-panel" id="lbPanel">
    <div class="lb-cap" id="lbCap"></div>
    <div class="lb-acts">
      <button class="lb-act" id="lbLike"><i data-lucide="heart"></i><span id="lbLikeN">0</span></button>
      <button class="lb-act" id="lbCmtBtn"><i data-lucide="message-circle"></i><span id="lbCmtN">0</span></button>
      <button class="lb-act" id="lbCard"><i data-lucide="image-down"></i>纪念卡</button>
    </div>
    <div class="lb-cmts" id="lbCmtList"></div>
    <div class="lb-cmt-form">
      <input class="input" id="lbCmtInput" placeholder="说一句，留在这一张上">
      <button class="btn sm primary" id="lbCmtSend">发</button>
    </div>
  </div>
</div>

<!-- 通用弹窗 -->
<div class="modal" id="modal">
  <div class="box card" style="position:relative">
    <div id="modalBody"></div>
  </div>
</div>

<div class="toast" id="toast"></div>

<audio id="bgm" preload="none"></audio>

<noscript><div style="padding:80px;text-align:center;color:#8b8ba8">这本纪念册需要开启 JavaScript 才能翻页。</div></noscript>

<script src="assets/lib/lucide.min.js"></script>
<script>
window.MEMORY_BOOT = {
  site_title: <?= json_encode($siteTitle, JSON_UNESCAPED_UNICODE) ?>,
  site_year: <?= json_encode($siteYear, JSON_UNESCAPED_UNICODE) ?>,
  site_quote: <?= json_encode($siteQuote, JSON_UNESCAPED_UNICODE) ?>,
  graduation_date: <?= json_encode($gradDate, JSON_UNESCAPED_UNICODE) ?>
};
</script>
<script src="assets/js/core.js?v=2.7"></script>
<script src="assets/js/views.js?v=2.7"></script>
<script src="assets/js/social.js?v=2.7"></script>
<script src="assets/js/player.js?v=2.7"></script>
<script src="assets/js/pwa.js?v=2.7"></script>
<script src="assets/js/boot.js?v=2.7"></script>
<script>
if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  });
}
</script>
</body>
</html>
