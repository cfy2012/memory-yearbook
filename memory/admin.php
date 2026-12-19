<?php
// 资源版本号 = 相关文件的最新修改时间，上传即自动破缓存
$files = ['assets/css/admin.css', 'assets/js/admin.js',
          'assets/lib/lucide.min.js', 'assets/lib/xlsx.full.min.js'];
$ver = 0;
foreach ($files as $f) {
    $p = __DIR__ . '/' . $f;
    if (is_file($p)) $ver = max($ver, (int)filemtime($p));
}
$ver = $ver ?: time();

// 后台页面一律不缓存，避免拿到旧 HTML 配新 JS
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');
?>
<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<meta name="theme-color" content="#6366f1">
<title>管理后台 · 同学录</title>
<link rel="manifest" href="manifest.json">
<link rel="stylesheet" href="assets/css/admin.css?v=<?php echo $ver; ?>">
<!-- 图标 / Excel 库走本地文件，零外部依赖 -->
<script src="assets/lib/lucide.min.js?v=<?php echo $ver; ?>" defer></script>
<script src="assets/lib/xlsx.full.min.js?v=<?php echo $ver; ?>" defer></script>
</head>
<body>

<!-- ============ 登录 ============ -->
<div class="login-screen" id="loginScreen">
  <div class="login-card glass-card">
    <div class="login-logo"><span style="font-size:30px">🛡</span></div>
    <div class="login-title">管理后台</div>
    <div class="login-sub">同学录 · 内容与系统管理</div>
    <form id="loginForm">
      <div class="form-group" style="text-align:left">
        <label class="form-label">管理员账号</label>
        <input class="form-input" id="loginUser" value="admin" autocomplete="username">
      </div>
      <div class="form-group" style="text-align:left">
        <label class="form-label">密码</label>
        <input class="form-input" id="loginPwd" type="password" autocomplete="current-password" placeholder="请输入密码">
      </div>
      <div class="captcha-row hide" id="captchaRow">
        <div class="captcha-q" id="captchaQ">—</div>
        <input class="form-input" id="loginCaptcha" placeholder="答案" style="max-width:110px" inputmode="numeric">
      </div>
      <button class="btn btn-primary" id="loginBtn" type="submit"
              style="width:100%;margin-top:14px;min-height:44px">登录</button>
      <div class="login-err" id="loginErr"></div>
    </form>
  </div>
</div>

<!-- ============ 主界面 ============ -->
<div class="admin-layout" id="adminLayout">
  <button class="mobile-menu-btn" id="menuBtn" aria-label="菜单">☰</button>
  <div class="mobile-overlay" id="mobileOverlay"></div>

  <aside class="admin-sidebar" id="sidebar">
    <div class="logo">YEARBOOK ADMIN</div>
    <nav id="sidebarNav"></nav>
    <div style="margin-top:18px;padding:0 4px">
      <div class="form-hint" id="whoami" style="margin-bottom:8px"></div>
      <a class="btn btn-ghost btn-sm" href="index.php" target="_blank"
         style="width:100%;margin-bottom:6px">👁 查看前台</a>
      <button class="btn btn-ghost btn-sm" id="themeBtn" style="width:100%;margin-bottom:6px">☀️</button>
      <button class="btn btn-danger btn-sm" id="logoutBtn" style="width:100%">退出登录</button>
    </div>
  </aside>

  <main class="admin-main">
    <div class="toolbar" style="margin-bottom:16px">
      <div class="search-box" style="max-width:420px">
        <input id="globalSearch" placeholder="全局搜索同学 / 留言 / 寄语 / 聊天…（快捷键 /）">
      </div>
      <div class="grow"></div>
      <button class="btn btn-ghost btn-icon" id="noticeBtn" title="站内通知" style="position:relative">
        🔔<span id="noticeDot" style="display:none;position:absolute;top:4px;right:4px;width:8px;height:8px;border-radius:50%;background:#ef4444"></span>
      </button>
    </div>

    <!-- 各面板容器：内容由 assets/js/admin.js 按需渲染 -->
    <div class="admin-panel" id="panel-dashboard"></div>
    <div class="admin-panel" id="panel-trend"></div>
    <div class="admin-panel" id="panel-visits"></div>

    <div class="admin-panel" id="panel-photos"></div>
    <div class="admin-panel" id="panel-classmates"></div>
    <div class="admin-panel" id="panel-teachers"></div>
    <div class="admin-panel" id="panel-approvals"></div>
    <div class="admin-panel" id="panel-messages"></div>
    <div class="admin-panel" id="panel-memories"></div>
    <div class="admin-panel" id="panel-stats"></div>
    <div class="admin-panel" id="panel-fortunes"></div>
    <div class="admin-panel" id="panel-guestbook"></div>
    <div class="admin-panel" id="panel-capsules"></div>

    <div class="admin-panel" id="panel-chat"></div>
    <div class="admin-panel" id="panel-bgm"></div>
    <div class="admin-panel" id="panel-mutes"></div>
    <div class="admin-panel" id="panel-badwords"></div>

    <div class="admin-panel" id="panel-notices"></div>
    <div class="admin-panel" id="panel-recycle"></div>
    <div class="admin-panel" id="panel-accounts"></div>
    <div class="admin-panel" id="panel-logs"></div>
    <div class="admin-panel" id="panel-backup"></div>
    <div class="admin-panel" id="panel-diag"></div>
    <div class="admin-panel" id="panel-pdf"></div>
    <div class="admin-panel" id="panel-settings"></div>
  </main>
</div>

<div class="toast" id="toast"></div>

<script src="assets/js/admin.js?v=<?php echo $ver; ?>"></script>
</body>
</html>
