<?php
session_start();
$step = isset($_GET['step']) ? (int)$_GET['step'] : 1;
$msg = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST' && $step === 2) {
  $host = trim($_POST['host']);
  $dbname = trim($_POST['dbname']);
  $user = trim($_POST['user']);
  $pass = $_POST['pass'];
  $gatePwd = trim($_POST['gate_pwd']);
  $adminPwd = trim($_POST['admin_pwd']);

  try {
    $pdo = new PDO("mysql:host=$host;dbname=$dbname;charset=utf8mb4", $user, $pass,
      [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);

    // 建表
    $pdo->exec("CREATE TABLE IF NOT EXISTS settings (`key` varchar(64) PRIMARY KEY, `value` text) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $pdo->exec("CREATE TABLE IF NOT EXISTS photos (id int AUTO_INCREMENT PRIMARY KEY, url varchar(500), title varchar(200), date varchar(50), sort_order int DEFAULT 0) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $pdo->exec("CREATE TABLE IF NOT EXISTS classmates (id int AUTO_INCREMENT PRIMARY KEY, name varchar(100), avatar varchar(20), role varchar(50), zodiac varchar(20), location varchar(200), motto varchar(300), quote text) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $pdo->exec("CREATE TABLE IF NOT EXISTS teachers (id int AUTO_INCREMENT PRIMARY KEY, name varchar(50) NOT NULL, username varchar(50) DEFAULT '', pwd varchar(255) DEFAULT '', subject varchar(50) DEFAULT '', title varchar(50) DEFAULT '', avatar varchar(20) DEFAULT '', motto varchar(300) DEFAULT '', quote text, status tinyint DEFAULT 1, sort_order int DEFAULT 0, last_login datetime DEFAULT NULL, created_at timestamp DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $pdo->exec("CREATE TABLE IF NOT EXISTS messages (id int AUTO_INCREMENT PRIMARY KEY, author varchar(100), role varchar(100), avatar varchar(20), content text) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $pdo->exec("CREATE TABLE IF NOT EXISTS memories (id int AUTO_INCREMENT PRIMARY KEY, date varchar(50), title varchar(200), type varchar(50), description text, sort_order int DEFAULT 0) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $pdo->exec("CREATE TABLE IF NOT EXISTS stats (id int AUTO_INCREMENT PRIMARY KEY, icon varchar(50), num int, label varchar(200)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $pdo->exec("CREATE TABLE IF NOT EXISTS fortunes (id int AUTO_INCREMENT PRIMARY KEY, text text, tag varchar(50)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $pdo->exec("CREATE TABLE IF NOT EXISTS guestbook (id int AUTO_INCREMENT PRIMARY KEY, name varchar(100), content text, likes int DEFAULT 0, created_at datetime DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $pdo->exec("CREATE TABLE IF NOT EXISTS capsules (id int AUTO_INCREMENT PRIMARY KEY, from_who varchar(100), target varchar(200), content text, created_at datetime DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    // 初始设置
    $stmt = $pdo->prepare('INSERT IGNORE INTO settings (`key`, `value`) VALUES (?, ?)');
    $stmt->execute(['site_title', '我们的四年']);
    $stmt->execute(['site_year', '2023 — 2027']);
    $stmt->execute(['site_quote', '']);
    $stmt->execute(['graduation_date', '2027-04-01 09:00:00']);
    $stmt->execute(['gate_pwd', password_hash($gatePwd ?: '2023', PASSWORD_DEFAULT)]);
    $stmt->execute(['admin_pwd', password_hash($adminPwd ?: '123456', PASSWORD_DEFAULT)]);

    // 写 config.php
    $configContent = "<?php\n";
    $configContent .= "error_reporting(0);\nini_set('display_errors', 0);\nsession_start();\n";
    $configContent .= "session_set_cookie_params(['lifetime'=>0,'path'=>'/','httponly'=>true,'samesite'=>'Lax']);\n\n";
    $configContent .= "define('DB_HOST', " . var_export($host, true) . ");\n";
    $configContent .= "define('DB_NAME', " . var_export($dbname, true) . ");\n";
    $configContent .= "define('DB_USER', " . var_export($user, true) . ");\n";
    $configContent .= "define('DB_PASS', " . var_export($pass, true) . ");\n";
    $configContent .= "define('DB_CHARSET', 'utf8mb4');\n\n";
    $configContent .= file_get_contents(__DIR__ . '/config_template.php');

    file_put_contents(__DIR__ . '/config.php', $configContent);

    $step = 3;
  } catch (PDOException $e) {
    $msg = '错误：' . $e->getMessage();
    $step = 1;
  }
}
?>
<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<title>安装向导</title>
<style>
body { background:#0a0a1a; color:#e2e8f0; font-family:"Microsoft YaHei",sans-serif; display:flex; justify-content:center; align-items:center; min-height:100vh; margin:0; }
.box { background:rgba(26,26,46,0.8); border:1px solid rgba(99,102,241,0.2); border-radius:16px; padding:40px; width:100%; max-width:480px; }
h1 { font-size:22px; margin-bottom:8px; }
p { color:#8892b0; font-size:14px; margin-bottom:24px; }
label { display:block; font-size:13px; margin-bottom:6px; }
input { width:100%; padding:10px 14px; background:#1e1e3a; border:1px solid #2a2a4a; border-radius:8px; color:#fff; margin-bottom:16px; box-sizing:border-box; }
input:focus { outline:none; border-color:#6366f1; }
button { width:100%; padding:12px; background:linear-gradient(135deg,#6366f1,#8b5cf6); color:#fff; border:none; border-radius:8px; font-size:15px; cursor:pointer; }
.error { background:rgba(239,68,68,0.15); color:#ef4444; padding:12px; border-radius:8px; margin-bottom:16px; font-size:13px; }
.ok { color:#10b981; }
</style>
</head>
<body>
<div class="box">
<?php if ($step === 1): ?>
  <h1>初始化安装</h1>
  <p>填数据库信息（虚拟主机控制面板里能查到）</p>
  <?php if ($msg): ?><div class="error"><?= htmlspecialchars($msg) ?></div><?php endif; ?>
  <form method="POST" action="install.php?step=2">
    <label>数据库地址</label>
    <input name="host" value="127.0.0.1" required>
    <label>数据库名</label>
    <input name="dbname" required>
    <label>数据库用户名</label>
    <input name="user" required>
    <label>数据库密码</label>
    <input name="pass" type="password">
    <label>访客密码</label>
    <input name="gate_pwd" value="2023" required>
    <label>管理员密码</label>
    <input name="admin_pwd" value="123456" required>
    <button type="submit">开始安装</button>
  </form>
<?php elseif ($step === 3): ?>
  <h1 class="ok">安装完成</h1>
  <p style="margin-bottom:8px;">表建好了，配置写好了。</p>
  <p style="margin-bottom:24px;">请删除 <b>install.php</b> 和 <b>config_template.php</b>，然后：</p>
  <p><a href="admin.php" style="color:#6366f1;">→ 进入管理后台</a></p>
  <p><a href="index.php" style="color:#6366f1;">→ 查看前台</a></p>
<?php endif; ?>
</div>
</body>
</html>
