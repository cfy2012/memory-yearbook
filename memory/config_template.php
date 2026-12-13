
/**
 * PDO 获取 — static 单例 + ping 断线重连
 * （解决 "MySQL server has gone away" 长时间闲置后挂死的问题）
 */
function getDB() {
  static $pdo = null;
  if ($pdo !== null) {
    try {
      $pdo->query('SELECT 1');
      return $pdo;
    } catch (PDOException $e) {
      $pdo = null;
    }
  }
  $charsets = ['utf8mb4', 'utf8'];
  $lastError = '';
  foreach ($charsets as $cs) {
    try {
      $pdo = new PDO(
        'mysql:host=' . DB_HOST . ';dbname=' . DB_NAME . ';charset=' . $cs,
        DB_USER,
        DB_PASS,
        [
          PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
          PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
          PDO::ATTR_EMULATE_PREPARES => false,
          PDO::ATTR_TIMEOUT => 10,
        ]
      );
      return $pdo;
    } catch (PDOException $e) {
      $lastError = $e->getMessage();
      if (stripos($lastError, 'Unknown character set') === false) break;
    }
  }
  http_response_code(500);
  header('Content-Type: application/json; charset=utf-8');
  die(json_encode(['error' => '数据库连接失败: ' . $lastError], JSON_UNESCAPED_UNICODE));
}

function setting($key, $default = '') {
  try {
    $pdo = getDB();
    $stmt = $pdo->prepare('SELECT `value` FROM settings WHERE `key` = ?');
    $stmt->execute([$key]);
    $row = $stmt->fetch();
    return $row ? $row['value'] : $default;
  } catch (Exception $e) {
    return $default;
  }
}

function check_password($input, $stored) {
  if (password_get_info($stored)['algo']) {
    return password_verify($input, $stored);
  }
  return hash_equals($stored, $input);
}

function require_admin() {
  if (empty($_SESSION['is_admin'])) {
    http_response_code(403);
    header('Content-Type: application/json; charset=utf-8');
    die(json_encode(['error' => 'unauthorized'], JSON_UNESCAPED_UNICODE));
  }
}

function require_gate() {
  if (empty($_SESSION['gate_passed'])) {
    http_response_code(401);
    header('Content-Type: application/json; charset=utf-8');
    die(json_encode(['error' => 'gate required'], JSON_UNESCAPED_UNICODE));
  }
}

function json_out($data) {
  header('Content-Type: application/json; charset=utf-8');
  echo json_encode($data, JSON_UNESCAPED_UNICODE);
  exit;
}

function clean($str) {
  return trim(strip_tags($str));
}
