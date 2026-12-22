<?php
/**
 * Memory / Yearbook —— 统一 API
 *
 * 分区说明：
 *   [前台]  index.php 使用的接口，签名保持不变，只做增强（敏感词屏蔽、禁言、访问统计）
 *   [后台]  admin.php 使用的接口
 *   [兼容]  旧版 admin.php 用过的接口，保留以免浏览器拿到旧页面时直接崩
 */
require_once __DIR__ . '/config.php';
require_once __DIR__ . '/migrate.php';
require_once __DIR__ . '/gh_lib.php';

// 每次请求先确保表结构是最新的（版本一致时仅一次查询，几乎零开销）
run_migration();

// ============================================================
// 基础工具
// ============================================================

/** 每张表：可写列 + 中文名 + 主键展示字段 + 是否支持排序 */
function table_meta() {
    return [
        'photos'     => ['label' => '相册', 'order' => 'sort_order', 'title' => 'title',
                         'cols' => ['url', 'title', 'date', 'sort_order', 'thumb']],
        'classmates' => ['label' => '同学', 'order' => 'sort_order', 'title' => 'name',
                         'cols' => ['name', 'avatar', 'role', 'zodiac', 'location', 'motto', 'quote',
                                    'birthday', 'gender', 'hometown', 'qq', 'wechat', 'dream', 'food',
                                    'song', 'status', 'username', 'sort_order']],
        // 用户三类：admin(admins) / student(classmates) / teacher(teachers)，各用各的表
        'teachers'   => ['label' => '老师', 'order' => 'sort_order', 'title' => 'name',
                         'cols' => ['name', 'subject', 'title', 'avatar', 'motto', 'quote',
                                    'status', 'username', 'sort_order']],
        'messages'   => ['label' => '寄语', 'order' => null, 'title' => 'author',
                         'cols' => ['author', 'role', 'avatar', 'content']],
        'memories'   => ['label' => '回忆录', 'order' => 'sort_order', 'title' => 'title',
                         'cols' => ['date', 'title', 'type', 'description', 'sort_order']],
        'stats'      => ['label' => '账单数字', 'order' => 'sort_order', 'title' => 'label',
                         'cols' => ['icon', 'num', 'label', 'sort_order']],
        'fortunes'   => ['label' => '今日运势', 'order' => null, 'title' => 'text',
                         'cols' => ['text', 'tag']],
        'guestbook'  => ['label' => '留言', 'order' => null, 'title' => 'name',
                         'cols' => ['name', 'content', 'approved', 'likes']],
        'capsules'   => ['label' => '时光胶囊', 'order' => null, 'title' => 'target',
                         'cols' => ['from_who', 'target', 'content', 'unlock_at']],
        'chat_messages' => ['label' => '聊天记录', 'order' => null, 'title' => 'name',
                            'cols' => ['name', 'message', 'to_name', 'is_dm', 'mentioned_names']],
    ];
}

function table_cols($table) {
    $m = table_meta();
    return isset($m[$table]) ? $m[$table]['cols'] : null;
}

function table_required($table) {
    $map = [
        'photos'     => ['url'],
        'classmates' => ['name'],
        'teachers'   => ['name'],
        'profile_pending' => ['user_name'],
        'messages'   => ['content'],
        'memories'   => ['title'],
        'stats'      => ['label'],
        'fortunes'   => ['text'],
        'guestbook'  => ['name', 'content'],
        'capsules'   => ['content'],
        'chat_messages' => ['message'],
    ];
    return $map[$table] ?? [];
}

function client_ip() {
    foreach (['HTTP_X_FORWARDED_FOR', 'HTTP_X_REAL_IP', 'REMOTE_ADDR'] as $k) {
        if (!empty($_SERVER[$k])) {
            $ip = explode(',', $_SERVER[$k])[0];
            return substr(trim($ip), 0, 64);
        }
    }
    return '0.0.0.0';
}

/**
 * 当前前台身份：admin（后台管理员）/ teacher（老师）/ student（学生）/ guest
 * 三类用户各用各的表，会话里各自独立的 id，互不混用
 */
function current_user_type() {
    if (!empty($_SESSION['is_admin']))   return 'admin';
    if (!empty($_SESSION['teacher_id'])) return 'teacher';
    if (!empty($_SESSION['classmate_id'])) return 'student';
    return 'guest';
}

function current_admin() {
    return [
        'username' => $_SESSION['admin_user'] ?? 'admin',
        'name'     => $_SESSION['admin_name'] ?? '管理员',
        'role'     => $_SESSION['admin_role'] ?? 'super',
    ];
}

/** 权限：view=只读可看 / edit=可改内容 / manage=可改设置与账号 */
function require_perm($need = 'view') {
    require_admin();
    $rank = ['readonly' => 1, 'mod' => 2, 'super' => 3];
    $needRank = ['view' => 1, 'edit' => 2, 'manage' => 3][$need] ?? 3;
    $role = current_admin()['role'];
    if (($rank[$role] ?? 3) < $needRank) {
        json_out(['ok' => false, 'error' => '权限不足：当前角色「' . $role . '」不能执行该操作']);
    }
}

function admin_log($action, $target = '', $detail = '') {
    try {
        $a = current_admin();
        $st = getDB()->prepare(
            'INSERT INTO `admin_log` (admin_name, admin_role, action, target, detail, ip) VALUES (?,?,?,?,?,?)'
        );
        $st->execute([$a['name'], $a['role'], $action, $target,
                      mb_substr((string)$detail, 0, 500), client_ip()]);
    } catch (Exception $e) { /* 日志失败绝不影响主流程 */ }
}

function push_notice($kind, $title) {
    try {
        getDB()->prepare('INSERT INTO `admin_notice` (`kind`, `title`) VALUES (?,?)')
               ->execute([$kind, mb_substr($title, 0, 200)]);
    } catch (Exception $e) {}
}

/** 敏感词屏蔽：命中就替换成等长 *，并返回是否命中 */
function filter_text($text) {
    $hit = false;
    try {
        $words = getDB()->query('SELECT `word` FROM `badwords`')->fetchAll(PDO::FETCH_COLUMN);
    } catch (Exception $e) { return [$text, false]; }

    foreach ($words as $w) {
        $w = trim((string)$w);
        if ($w === '') continue;
        $pat = '/' . preg_quote($w, '/') . '/iu';
        if (preg_match($pat, $text)) {
            $hit = true;
            $text = preg_replace($pat, str_repeat('*', mb_strlen($w)), $text);
        }
    }
    return [$text, $hit];
}

/** 是否被禁言 */
function is_muted($name) {
    try {
        $st = getDB()->prepare('SELECT `until_ts` FROM `mutes` WHERE `name` = ? ORDER BY `id` DESC LIMIT 1');
        $st->execute([$name]);
        $until = $st->fetchColumn();
        if ($until === false) return 0;
        $until = (int)$until;
        return ($until === 0 || $until > time()) ? $until : 0;
    } catch (Exception $e) { return 0; }
}

function track_visit($page) {
    try {
        $h = substr(hash('sha256', client_ip() . 'mem_visit_salt'), 0, 32);
        getDB()->prepare('INSERT INTO `visits` (`day`, `page`, `ip_hash`) VALUES (CURDATE(), ?, ?)')
               ->execute([substr($page, 0, 64), $h]);
    } catch (Exception $e) {}
}

/** 通用分页查询（表名/排序列都走白名单） */
function paged_query($table, $page, $size, $sort, $dir, $q, $extraWhere = '') {
    $meta = table_meta();
    if (!isset($meta[$table])) json_out(['ok' => false, 'error' => '不支持的表']);
    $cols = $meta[$table]['cols'];

    $page = max(1, (int)$page);
    $size = min(200, max(5, (int)$size ?: 20));
    $dir  = (strtolower($dir) === 'asc') ? 'ASC' : 'DESC';

    // 排序列白名单
    $allowedSort = array_merge($cols, ['id', 'created_at', 'likes']);
    if (!in_array($sort, $allowedSort, true)) {
        $sort = $meta[$table]['order'] ?: 'id';
    }
    // 排序方向：有 sort_order 的表默认升序更符合直觉
    if ($sort === 'sort_order' && !$dir) $dir = 'ASC';

    $where = [];
    $args  = [];

    if ($q !== '') {
        $like = [];
        foreach ($cols as $c) {
            if (in_array($c, ['sort_order', 'num', 'approved', 'status', 'likes'], true)) continue;
            $like[] = "`$c` LIKE ?";
            $args[] = '%' . $q . '%';
        }
        if ($like) $where[] = '(' . implode(' OR ', $like) . ')';
    }
    if ($extraWhere !== '') $where[] = $extraWhere;

    $whereSql = $where ? (' WHERE ' . implode(' AND ', $where)) : '';
    $pdo = getDB();

    $cst = $pdo->prepare("SELECT COUNT(*) FROM `$table`" . $whereSql);
    $cst->execute($args);
    $total = (int)$cst->fetchColumn();

    $offset = ($page - 1) * $size;
    $sql = "SELECT * FROM `$table`" . $whereSql . " ORDER BY `$sort` $dir LIMIT $size OFFSET $offset";
    $st = $pdo->prepare($sql);
    $st->execute($args);

    return [
        'ok'    => true,
        'rows'  => $st->fetchAll(),
        'total' => $total,
        'page'  => $page,
        'size'  => $size,
        'pages' => (int)ceil($total / max(1, $size)),
    ];
}

// 增强：统一读取 POST 数据（JSON body / FormData / $_POST 三兼容）
$rawBody = @file_get_contents('php://input');
$POST = $_POST;
if ($rawBody && is_string($rawBody)) {
    $decoded = json_decode($rawBody, true);
    if (is_array($decoded)) $POST = array_merge($POST, $decoded);
    else { parse_str($rawBody, $parsed); if (is_array($parsed)) $POST = array_merge($POST, $parsed); }
}

$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];

// ========== 全局防崩 try-catch ==========
try {

// debug 端点：直接在浏览器访问 api.php?action=ping 测 db 连接
if ($action === 'ping') {
    $out = ['php' => PHP_VERSION];
    try {
        $pdo = getDB();
        $out['db'] = 'OK';
        $out['tables'] = [];
        $tables = ['settings','classmates','teachers','photos','messages','memories','stats','fortunes','guestbook',
                   'capsules','chat_messages','moods','format_messages',
                   'recycle','admins','admin_log','login_try','mutes','visits','admin_notice','badwords'];
        foreach ($tables as $t) {
            try {
                $pdo->query("SELECT 1 FROM `$t` LIMIT 1");
                $out['tables'][$t] = 'OK';
            } catch (Exception $e) {
                $out['tables'][$t] = 'MISSING';
            }
        }
        $out['schema_ver'] = setting('schema_ver', '(未设置)');
        $out['setting_admin_pwd'] = setting('admin_pwd', '(未设置)');
        $out['setting_gate_pwd']  = setting('gate_pwd', '(未设置)');
    } catch (Exception $e) {
        $out['db'] = 'FAIL: ' . $e->getMessage();
    }
    echo json_encode($out, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
    exit;
}

switch ($action) {

  // ============================================================
  //  登录 / 会话
  // ============================================================

  case 'captcha':
    // 纯算术验证码：不依赖 GD 扩展，虚拟主机也能用
    $a = random_int(2, 9);
    $b = random_int(2, 9);
    $op = ['+', '-'][random_int(0, 1)];
    if ($op === '-' && $b > $a) { $t = $a; $a = $b; $b = $t; }
    $_SESSION['captcha_ans'] = ($op === '+') ? ($a + $b) : ($a - $b);
    $_SESSION['captcha_at']  = time();
    json_out(['ok' => true, 'q' => "$a $op $b = ?"]);
    break;

  case 'login_admin':
    $pwd  = $POST['pwd'] ?? $POST['password'] ?? '';
    $user = trim($POST['username'] ?? 'admin');
    $ip   = client_ip();

    // 防爆破：10 分钟内失败 5 次则要求验证码
    try {
        $st = getDB()->prepare('SELECT COUNT(*) FROM `login_try` WHERE `ip` = ? AND `ok` = 0 AND `created_at` > (NOW() - INTERVAL 10 MINUTE)');
        $st->execute([$ip]);
        $fails = (int)$st->fetchColumn();
    } catch (Exception $e) { $fails = 0; }

    $needCaptcha = $fails >= 5;
    if ($needCaptcha) {
        $ans = $_SESSION['captcha_ans'] ?? null;
        $at  = $_SESSION['captcha_at'] ?? 0;
        $in  = trim((string)($POST['captcha'] ?? ''));
        if ($ans === null || (time() - $at) > 300) {
            json_out(['ok' => false, 'error' => '验证码已过期，请刷新', 'need_captcha' => true]);
        }
        if ((string)(int)$in !== (string)(int)$ans) {
            json_out(['ok' => false, 'error' => '验证码不对', 'need_captcha' => true]);
        }
    }

    $ok = false; $who = null;

    // 1) 先查管理员表（多管理员）
    try {
        $st = getDB()->prepare('SELECT * FROM `admins` WHERE `username` = ? LIMIT 1');
        $st->execute([$user]);
        $row = $st->fetch();
        if ($row && check_password($pwd, $row['password'])) {
            $ok  = true;
            $who = ['username' => $row['username'], 'name' => $row['name'] ?: $row['username'], 'role' => $row['role']];
            getDB()->prepare('UPDATE `admins` SET `last_login` = NOW() WHERE `id` = ?')->execute([$row['id']]);
        }
    } catch (Exception $e) {}

    // 2) 兜底：settings.admin_pwd（老的单密码模式）
    if (!$ok) {
        $stored = setting('admin_pwd', '');
        if ($stored === '') $stored = '123456';
        if (check_password($pwd, $stored) && ($user === 'admin' || $user === '')) {
            $ok  = true;
            $who = ['username' => 'admin', 'name' => '管理员', 'role' => 'super'];
        }
    }

    try {
        getDB()->prepare('INSERT INTO `login_try` (`ip`, `ok`) VALUES (?,?)')->execute([$ip, $ok ? 1 : 0]);
    } catch (Exception $e) {}

    if ($ok) {
        // 防会话固定
        session_regenerate_id(true);
        $_SESSION['is_admin']   = true;
        $_SESSION['user_type']  = 'admin';
        unset($_SESSION['classmate_id'], $_SESSION['teacher_id']);
        $_SESSION['admin_user'] = $who['username'];
        $_SESSION['admin_name'] = $who['name'];
        $_SESSION['admin_role'] = $who['role'];
        unset($_SESSION['captcha_ans'], $_SESSION['captcha_at']);
        admin_log('登录', 'admin', $who['username'] . ' 登录成功');
        json_out(['ok' => true, 'admin' => $who]);
    }
    json_out(['ok' => false, 'error' => '账号或密码不对', 'need_captcha' => $fails + 1 >= 5]);
    break;

  case 'logout':
    admin_log('退出', 'admin', '主动退出登录');
    session_destroy();
    json_out(['ok' => true]);
    break;

  case 'admin_me':
    if (empty($_SESSION['is_admin'])) json_out(['ok' => false]);
    json_out(['ok' => true, 'admin' => current_admin()]);
    break;

  // ============================================================
  //  管理员账号（多管理员 + 角色）—— 仅超管
  // ============================================================

  case 'accounts_list':
    require_perm('manage');
    $rows = getDB()->query('SELECT id, username, name, role, is_default, last_login, created_at FROM `admins` ORDER BY id')->fetchAll();
    json_out(['ok' => true, 'rows' => $rows]);
    break;

  case 'accounts_save':
    require_perm('manage');
    $id   = (int)($POST['id'] ?? 0);
    $un   = trim($POST['username'] ?? '');
    $name = trim($POST['name'] ?? '');
    $role = $POST['role'] ?? 'mod';
    $pwd  = (string)($POST['password'] ?? '');
    if ($un === '') json_out(['ok' => false, 'error' => '账号不能为空']);
    if (!in_array($role, ['super', 'mod', 'readonly'], true)) $role = 'mod';

    if ($id > 0) {
        $st = getDB()->prepare('SELECT `is_default` FROM `admins` WHERE `id` = ?');
        $st->execute([$id]);
        $isDef = (int)$st->fetchColumn();
        if ($isDef === 1 && $role !== 'super') json_out(['ok' => false, 'error' => '默认超管不能被降级']);

        if ($pwd !== '') {
            getDB()->prepare('UPDATE `admins` SET `username`=?, `name`=?, `role`=?, `password`=? WHERE `id`=?')
                   ->execute([$un, $name, $role, password_hash($pwd, PASSWORD_DEFAULT), $id]);
        } else {
            getDB()->prepare('UPDATE `admins` SET `username`=?, `name`=?, `role`=? WHERE `id`=?')
                   ->execute([$un, $name, $role, $id]);
        }
        admin_log('编辑管理员', 'admins', "id=$id $un/$role");
    } else {
        if (strlen($pwd) < 4) json_out(['ok' => false, 'error' => '新账号密码至少 4 位']);
        try {
            getDB()->prepare('INSERT INTO `admins` (`username`,`password`,`name`,`role`) VALUES (?,?,?,?)')
                   ->execute([$un, password_hash($pwd, PASSWORD_DEFAULT), $name, $role]);
        } catch (Exception $e) {
            json_out(['ok' => false, 'error' => '账号已存在']);
        }
        admin_log('新增管理员', 'admins', "$un/$role");
    }
    json_out(['ok' => true]);
    break;

  case 'accounts_delete':
    require_perm('manage');
    $id = (int)($POST['id'] ?? 0);
    $st = getDB()->prepare('SELECT `is_default`, `username` FROM `admins` WHERE `id` = ?');
    $st->execute([$id]);
    $row = $st->fetch();
    if (!$row) json_out(['ok' => false, 'error' => '账号不存在']);
    if ((int)$row['is_default'] === 1) json_out(['ok' => false, 'error' => '默认超管不能删除']);
    if ($row['username'] === current_admin()['username']) json_out(['ok' => false, 'error' => '不能删除自己']);
    getDB()->prepare('DELETE FROM `admins` WHERE `id` = ?')->execute([$id]);
    admin_log('删除管理员', 'admins', $row['username']);
    json_out(['ok' => true]);
    break;

  // ============================================================
  //  列表（分页 / 排序 / 搜索）
  // ============================================================

  case 'list':
    require_perm('view');
    $table = $POST['table'] ?? $_GET['table'] ?? '';
    $res = paged_query(
        $table,
        $POST['page'] ?? 1,
        $POST['size'] ?? 20,
        $POST['sort'] ?? 'id',
        $POST['dir']  ?? 'desc',
        trim((string)($POST['q'] ?? '')),
        (string)($POST['filter'] ?? '')
    );
    $res['meta'] = table_meta()[strval($table)] ?? null;
    json_out($res);
    break;

  case 'counts':
    require_perm('view');
    $out = [];
    foreach (['photos','classmates','teachers','messages','memories','stats','fortunes','guestbook','capsules'] as $t) {
        try { $out[$t] = (int)getDB()->query("SELECT COUNT(*) FROM `$t`")->fetchColumn(); }
        catch (Exception $e) { $out[$t] = 0; }
    }
    // 待审留言 / 未读通知 / 回收站
    try { $out['pending_guestbook'] = (int)getDB()->query('SELECT COUNT(*) FROM `guestbook` WHERE `approved` = 0')->fetchColumn(); }
    catch (Exception $e) { $out['pending_guestbook'] = 0; }
    try { $out['pending_profiles'] = (int)getDB()->query("SELECT COUNT(*) FROM `profile_pending` WHERE `status` = 'pending'")->fetchColumn(); }
    catch (Exception $e) { $out['pending_profiles'] = 0; }
    try { $out['unread_notice'] = (int)getDB()->query('SELECT COUNT(*) FROM `admin_notice` WHERE `is_read` = 0')->fetchColumn(); }
    catch (Exception $e) { $out['unread_notice'] = 0; }
    try { $out['recycle'] = (int)getDB()->query('SELECT COUNT(*) FROM `recycle`')->fetchColumn(); }
    catch (Exception $e) { $out['recycle'] = 0; }
    try { $out['soon_capsule'] = (int)getDB()->query('SELECT COUNT(*) FROM `capsules` WHERE `unlock_at` IS NOT NULL AND `unlock_at` <= (NOW() + INTERVAL 7 DAY)')->fetchColumn(); }
    catch (Exception $e) { $out['soon_capsule'] = 0; }
    json_out(['ok' => true, 'counts' => $out]);
    break;

  // ============================================================
  //  单条增改 / 删除（软删除进回收站）/ 批量 / 排序
  // ============================================================

  case 'save':
  case 'admin_save':   // 兼容旧前端
    require_perm('edit');
    $table = $POST['table'] ?? '';
    $id = isset($POST['id']) && $POST['id'] !== '' ? (int)$POST['id'] : null;
    $data = is_array($POST['data'] ?? null) ? $POST['data'] : json_decode($POST['data'] ?? '{}', true);
    if (!$table || !$data) json_out(['ok' => false, 'error' => '参数不全']);

    $colsOk = table_cols($table);
    if ($colsOk === null) json_out(['ok' => false, 'error' => 'bad table']);
    $data = array_intersect_key($data, array_flip($colsOk));
    if (!$data) json_out(['ok' => false, 'error' => '没有可写入的列']);

    foreach (['sort_order', 'num', 'approved', 'status', 'likes'] as $ic) {
        if (isset($data[$ic])) $data[$ic] = (int)$data[$ic];
    }

    $cols = array_keys($data);
    if ($id === null) {
        $ph = implode(',', array_fill(0, count($cols), '?'));
        $cl = implode(',', array_map(fn($c) => "`$c`", $cols));
        getDB()->prepare("INSERT INTO `$table` ($cl) VALUES ($ph)")->execute(array_values($data));
        $newId = getDB()->lastInsertId();
        admin_log('新增', $table, 'id=' . $newId);
        json_out(['ok' => true, 'id' => $newId]);
    } else {
        $set = implode(',', array_map(fn($c) => "`$c` = ?", $cols));
        $vals = array_values($data);
        $vals[] = $id;
        getDB()->prepare("UPDATE `$table` SET $set WHERE `id` = ?")->execute($vals);
        admin_log('编辑', $table, 'id=' . $id);
        json_out(['ok' => true]);
    }
    break;

  case 'del':
  case 'admin_delete':  // 兼容旧前端
    require_perm('edit');
    $table = $POST['table'] ?? '';
    $id = (int)($POST['id'] ?? 0);
    if (table_cols($table) === null) json_out(['ok' => false, 'error' => 'bad table']);

    // 先存进回收站再删
    try {
        $st = getDB()->prepare("SELECT * FROM `$table` WHERE `id` = ?");
        $st->execute([$id]);
        $row = $st->fetch();
        if ($row) {
            $title = table_meta()[$table]['title'] ?? 'id';
            $summary = mb_substr((string)($row[$title] ?? ('#' . $id)), 0, 100);
            getDB()->prepare('INSERT INTO `recycle` (`src_table`,`src_id`,`payload`,`summary`,`deleted_by`) VALUES (?,?,?,?,?)')
                   ->execute([$table, $id, json_encode($row, JSON_UNESCAPED_UNICODE), $summary, current_admin()['name']]);
        }
    } catch (Exception $e) {}

    getDB()->prepare("DELETE FROM `$table` WHERE `id` = ?")->execute([$id]);
    admin_log('删除', $table, 'id=' . $id);
    json_out(['ok' => true]);
    break;

  case 'bulk':
    require_perm('edit');
    $table = $POST['table'] ?? '';
    $op    = $POST['op'] ?? '';
    $ids   = $POST['ids'] ?? [];
    if (is_string($ids)) $ids = json_decode($ids, true);
    if (!is_array($ids) || !$ids) json_out(['ok' => false, 'error' => '没有选中项']);
    if (table_cols($table) === null) json_out(['ok' => false, 'error' => 'bad table']);
    $ids = array_values(array_filter(array_map('intval', $ids)));
    if (!$ids) json_out(['ok' => false, 'error' => '没有选中项']);
    $in = implode(',', array_fill(0, count($ids), '?'));
    $pdo = getDB();
    $n = 0;

    if ($op === 'delete') {
        // 批量软删除
        try {
            $st = $pdo->prepare("SELECT * FROM `$table` WHERE `id` IN ($in)");
            $st->execute($ids);
            $rows = $st->fetchAll();
            $title = table_meta()[$table]['title'] ?? 'id';
            $ins = $pdo->prepare('INSERT INTO `recycle` (`src_table`,`src_id`,`payload`,`summary`,`deleted_by`) VALUES (?,?,?,?,?)');
            foreach ($rows as $r) {
                $ins->execute([$table, $r['id'], json_encode($r, JSON_UNESCAPED_UNICODE),
                               mb_substr((string)($r[$title] ?? ('#' . $r['id'])), 0, 100), current_admin()['name']]);
            }
        } catch (Exception $e) {}
        $st = $pdo->prepare("DELETE FROM `$table` WHERE `id` IN ($in)");
        $st->execute($ids);
        $n = $st->rowCount();
    } elseif ($op === 'approve' || $op === 'reject') {
        $v = $op === 'approve' ? 1 : 0;
        $st = $pdo->prepare("UPDATE `guestbook` SET `approved` = $v WHERE `id` IN ($in)");
        $st->execute($ids);
        $n = $st->rowCount();
    } elseif ($op === 'enable' || $op === 'disable') {
        $v = $op === 'enable' ? 1 : 0;
        $st = $pdo->prepare("UPDATE `classmates` SET `status` = $v WHERE `id` IN ($in)");
        $st->execute($ids);
        $n = $st->rowCount();
    } else {
        json_out(['ok' => false, 'error' => '未知操作']);
    }

    admin_log('批量' . $op, $table, count($ids) . ' 项');
    json_out(['ok' => true, 'affected' => $n]);
    break;

  case 'reorder':
    require_perm('edit');
    $table = $POST['table'] ?? '';
    $ids = $POST['ids'] ?? [];
    if (is_string($ids)) $ids = json_decode($ids, true);
    $meta = table_meta();
    if (!isset($meta[$table]) || !$meta[$table]['order']) json_out(['ok' => false, 'error' => '该表不支持排序']);
    if (!is_array($ids) || !$ids) json_out(['ok' => false, 'error' => '没有数据']);
    $col = $meta[$table]['order'];
    $st = getDB()->prepare("UPDATE `$table` SET `$col` = ? WHERE `id` = ?");
    $i = 1;
    foreach ($ids as $id) $st->execute([$i++, (int)$id]);
    admin_log('排序', $table, count($ids) . ' 项');
    json_out(['ok' => true]);
    break;

  // ============================================================
  //  上传（支持多文件）
  // ============================================================

  case 'upload':
    require_perm('edit');
    if (!isset($_FILES['file']) && !isset($_FILES['files'])) json_out(['ok' => false, 'msg' => '无文件']);

    $allow = ['jpg','jpeg','png','gif','webp','mp3','ogg','mp4','pdf'];
    $dir = __DIR__ . '/uploads/';
    if (!is_dir($dir)) @mkdir($dir, 0755, true);

    // 单文件传 $_FILES['file']，多文件传 $_FILES['files']（数组）
    $bucket = [];
    if (isset($_FILES['file'])) {
        $bucket[] = $_FILES['file'];
    } else {
        $f = $_FILES['files'];
        if (is_array($f['name'])) {
            for ($i = 0; $i < count($f['name']); $i++) {
                $bucket[] = ['name'=>$f['name'][$i], 'tmp_name'=>$f['tmp_name'][$i], 'error'=>$f['error'][$i], 'size'=>$f['size'][$i]];
            }
        } else {
            $bucket[] = $f;
        }
    }

    $out = []; $err = [];
    foreach ($bucket as $f) {
        if (($f['error'] ?? 1) !== UPLOAD_ERR_OK) { $err[] = ($f['name'] ?? '?') . ' 上传失败'; continue; }
        $ext = strtolower(pathinfo($f['name'], PATHINFO_EXTENSION));
        if (!in_array($ext, $allow, true)) { $err[] = $f['name'] . ' 格式不支持'; continue; }
        if (($f['size'] ?? 0) > 8 * 1024 * 1024) { $err[] = $f['name'] . ' 超过 8MB'; continue; }
        $name = date('Ymd_His') . '_' . substr(md5(uniqid('', true)), 0, 8) . '.' . $ext;
        if (move_uploaded_file($f['tmp_name'], $dir . $name)) {
            $out[] = ['url' => 'uploads/' . $name, 'name' => $f['name']];
        } else {
            $err[] = $f['name'] . ' 保存失败';
        }
    }
    // 兼容旧调用（单个 file 直接要 url）
    if (count($out) === 1 && isset($_FILES['file'])) {
        json_out(['ok' => true, 'url' => $out[0]['url'], 'files' => $out, 'errors' => $err]);
    }
    json_out(['ok' => (bool)$out, 'files' => $out, 'errors' => $err]);
    break;

  // ============================================================
  //  回收站
  // ============================================================

  case 'recycle_list':
    require_perm('view');
    $res = paged_query('recycle', $POST['page'] ?? 1, $POST['size'] ?? 20, 'id', 'desc', '');
    json_out($res);
    break;

  case 'recycle_restore':
    require_perm('edit');
    $ids = $POST['ids'] ?? [];
    if (is_string($ids)) $ids = json_decode($ids, true);
    if (!is_array($ids) || !$ids) json_out(['ok' => false, 'error' => '没有选中项']);
    $pdo = getDB();
    $n = 0; $fail = [];
    foreach ($ids as $rid) {
        try {
            $st = $pdo->prepare('SELECT * FROM `recycle` WHERE `id` = ?');
            $st->execute([(int)$rid]);
            $r = $st->fetch();
            if (!$r) continue;
            $row = json_decode($r['payload'], true);
            if (!is_array($row)) continue;
            if (table_cols($r['src_table']) === null) { $fail[] = "表 {$r['src_table']} 已不支持"; continue; }

            $cols = array_keys($row);
            $cl = implode(',', array_map(fn($c) => "`$c`", $cols));
            // 已被占用则去掉主键，让数据库重新分配
            $ph = implode(',', array_fill(0, count($cols), '?'));
            try {
                $pdo->prepare("INSERT INTO `{$r['src_table']}` ($cl) VALUES ($ph)")->execute(array_values($row));
            } catch (Exception $e) {
                unset($row['id']);
                $cols = array_keys($row);
                $cl = implode(',', array_map(fn($c) => "`$c`", $cols));
                $ph = implode(',', array_fill(0, count($cols), '?'));
                $pdo->prepare("INSERT INTO `{$r['src_table']}` ($cl) VALUES ($ph)")->execute(array_values($row));
            }
            $pdo->prepare('DELETE FROM `recycle` WHERE `id` = ?')->execute([(int)$rid]);
            $n++;
        } catch (Exception $e) {
            $fail[] = '#' . $rid . ': ' . $e->getMessage();
        }
    }
    admin_log('还原', 'recycle', "$n 项");
    json_out(['ok' => true, 'restored' => $n, 'failed' => $fail]);
    break;

  case 'recycle_purge':
    require_perm('edit');
    $ids = $POST['ids'] ?? [];
    if (is_string($ids)) $ids = json_decode($ids, true);
    $pdo = getDB();
    if (is_array($ids) && $ids) {
        $ids = array_values(array_filter(array_map('intval', $ids)));
        $in = implode(',', array_fill(0, count($ids), '?'));
        $st = $pdo->prepare("DELETE FROM `recycle` WHERE `id` IN ($in)");
        $st->execute($ids);
        admin_log('彻底删除', 'recycle', count($ids) . ' 项');
        json_out(['ok' => true, 'deleted' => $st->rowCount()]);
    }
    $n = $pdo->exec('DELETE FROM `recycle`');
    admin_log('清空回收站', 'recycle', '');
    json_out(['ok' => true, 'deleted' => $n]);
    break;

  // ============================================================
  //  全局搜索（跨表）
  // ============================================================

  case 'search':
    require_perm('view');
    $q = trim((string)($POST['q'] ?? ''));
    if (mb_strlen($q) < 1) json_out(['ok' => true, 'groups' => []]);

    $groups = [];
    foreach (table_meta() as $t => $meta) {
        if ($t === 'chat_messages') continue;
        try {
            $res = paged_query($t, 1, 5, 'id', 'desc', $q);
            if ($res['total'] > 0) {
                $groups[] = ['table' => $t, 'label' => $meta['label'], 'total' => $res['total'], 'rows' => $res['rows']];
            }
        } catch (Exception $e) {}
    }
    json_out(['ok' => true, 'groups' => $groups, 'q' => $q]);
    break;

  // ============================================================
  //  备份 / 恢复
  // ============================================================

  case 'backup_export':
    require_perm('manage');
    $tables = ['settings','photos','classmates','teachers','messages','memories','stats','fortunes',
               'guestbook','capsules','chat_messages','moods','format_messages','profile_pending'];
    $data = []; $skipped = [];
    foreach ($tables as $t) {
        try { $data[$t] = getDB()->query("SELECT * FROM `$t`")->fetchAll(); }
        catch (Exception $e) { $skipped[] = $t; $data[$t] = []; }
    }
    admin_log('全库导出', 'backup', '共 ' . count($data) . ' 张表');
    json_out(['ok' => true, 'export_time' => date('Y-m-d H:i:s'), 'version' => '2.0',
              'skipped' => $skipped, 'data' => $data]);
    break;

  case 'backup_import':
    require_perm('manage');
    $raw = '';
    if (isset($_FILES['file']) && $_FILES['file']['error'] === UPLOAD_ERR_OK) {
        $raw = file_get_contents($_FILES['file']['tmp_name']);
    } else {
        $raw = (string)($POST['payload'] ?? '');
    }
    $in = json_decode($raw, true);
    if (!is_array($in) || !isset($in['data'])) json_out(['ok' => false, 'error' => '备份文件格式不对']);

    $allowed = ['settings','photos','classmates','teachers','messages','memories','stats','fortunes',
                'guestbook','capsules','chat_messages','moods','format_messages','profile_pending'];
    $pdo = getDB();
    $imported = 0; $failed = []; $unknown = [];

    foreach ($in['data'] as $t => $rows) {
        if (!in_array($t, $allowed, true)) { $unknown[] = $t; continue; }
        if (!is_array($rows) || !$rows) continue;

        if ($t === 'settings') {
            // settings 是 key/value，用 upsert
            try {
                $st = $pdo->prepare('INSERT INTO `settings` (`key`,`value`) VALUES (?,?) ON DUPLICATE KEY UPDATE `value`=VALUES(`value`)');
                foreach ($rows as $r) { $st->execute([$r['key'] ?? '', $r['value'] ?? '']); $imported++; }
            } catch (Exception $e) { $failed[] = "settings: " . $e->getMessage(); }
            continue;
        }

        foreach ($rows as $i => $row) {
            if (!is_array($row)) continue;
            try {
                $cols = array_keys($row);
                $cl = implode(',', array_map(fn($c) => "`$c`", $cols));
                $ph = implode(',', array_fill(0, count($cols), '?'));
                $pdo->prepare("INSERT INTO `$t` ($cl) VALUES ($ph)")->execute(array_values($row));
                $imported++;
            } catch (Exception $e) {
                // 主键冲突 → 去掉 id 再试一次
                try {
                    unset($row['id']);
                    $cols = array_keys($row);
                    $cl = implode(',', array_map(fn($c) => "`$c`", $cols));
                    $ph = implode(',', array_fill(0, count($cols), '?'));
                    $pdo->prepare("INSERT INTO `$t` ($cl) VALUES ($ph)")->execute(array_values($row));
                    $imported++;
                } catch (Exception $e2) {
                    if (count($failed) < 20) $failed[] = "$t 第" . ($i + 1) . "行: " . $e2->getMessage();
                }
            }
        }
    }
    admin_log('全库导入', 'backup', "成功 $imported 条");
    json_out(['ok' => true, 'imported' => $imported, 'failed' => $failed, 'unknown' => $unknown]);
    break;

  // ============================================================
  //  聊天管理
  // ============================================================

  case 'chat_list':
    require_perm('view');
    json_out(paged_query('chat_messages', $POST['page'] ?? 1, $POST['size'] ?? 20,
                         $_POST['sort'] ?? 'id', $POST['dir'] ?? 'desc', trim((string)($POST['q'] ?? ''))));
    break;

  case 'chat_delete':
    require_perm('edit');
    $ids = $POST['ids'] ?? [];
    if (is_string($ids)) $ids = json_decode($ids, true);
    if (!is_array($ids) || !$ids) json_out(['ok' => false, 'error' => '没有选中项']);
    $ids = array_values(array_filter(array_map('intval', $ids)));
    $in = implode(',', array_fill(0, count($ids), '?'));

    $pdo = getDB();
    $st = $pdo->prepare("SELECT * FROM `chat_messages` WHERE `id` IN ($in)");
    $st->execute($ids);
    $rows = $st->fetchAll();
    try {
        $ins = $pdo->prepare('INSERT INTO `recycle` (`src_table`,`src_id`,`payload`,`summary`,`deleted_by`) VALUES (?,?,?,?,?)');
        foreach ($rows as $r) {
            $ins->execute(['chat_messages', $r['id'], json_encode($r, JSON_UNESCAPED_UNICODE),
                           mb_substr(($r['name'] ?? '') . ': ' . ($r['message'] ?? ''), 0, 100), current_admin()['name']]);
        }
    } catch (Exception $e) {}
    $del = $pdo->prepare("DELETE FROM `chat_messages` WHERE `id` IN ($in)");
    $del->execute($ids);
    admin_log('删除聊天', 'chat_messages', count($ids) . ' 条');
    json_out(['ok' => true, 'deleted' => $del->rowCount()]);
    break;

  case 'chat_stats':
    require_perm('view');
    $days = min(90, max(7, (int)($POST['days'] ?? 14)));
    $daily = []; $top = [];
    try {
        $st = getDB()->query("SELECT DATE(`created_at`) d, COUNT(*) n FROM `chat_messages`
                              WHERE `created_at` > (NOW() - INTERVAL $days DAY)
                              GROUP BY DATE(`created_at`) ORDER BY d");
        $daily = $st->fetchAll();
    } catch (Exception $e) {}
    try {
        $top = getDB()->query("SELECT `name`, COUNT(*) n FROM `chat_messages`
                               GROUP BY `name` ORDER BY n DESC LIMIT 10")->fetchAll();
    } catch (Exception $e) {}
    try {
        $hour = getDB()->query("SELECT HOUR(`created_at`) h, COUNT(*) n FROM `chat_messages`
                                GROUP BY HOUR(`created_at`) ORDER BY h")->fetchAll();
    } catch (Exception $e) { $hour = []; }
    json_out(['ok' => true, 'daily' => $daily, 'top' => $top, 'hour' => $hour, 'days' => $days]);
    break;

  // ============================================================
  //  禁言 / 封禁
  // ============================================================

  case 'mutes_list':
    require_perm('view');
    $rows = getDB()->query('SELECT * FROM `mutes` ORDER BY `id` DESC LIMIT 200')->fetchAll();
    json_out(['ok' => true, 'rows' => $rows, 'now' => time()]);
    break;

  case 'mute_save':
    require_perm('edit');
    $name = trim($POST['name'] ?? '');
    $hours = (int)($POST['hours'] ?? 24);
    $reason = mb_substr(trim($POST['reason'] ?? ''), 0, 200);
    if ($name === '') json_out(['ok' => false, 'error' => '请填写要禁言的名字']);
    $until = $hours <= 0 ? 0 : (time() + $hours * 3600);
    getDB()->prepare('INSERT INTO `mutes` (`name`,`until_ts`,`reason`) VALUES (?,?,?)')
           ->execute([$name, $until, $reason]);
    admin_log('禁言', 'mutes', "$name / " . ($until ? date('Y-m-d H:i', $until) : '永久'));
    json_out(['ok' => true]);
    break;

  case 'mute_delete':
    require_perm('edit');
    $id = (int)($POST['id'] ?? 0);
    if ($id === 0) {
        $name = trim($POST['name'] ?? '');
        getDB()->prepare('DELETE FROM `mutes` WHERE `name` = ?')->execute([$name]);
        admin_log('解除禁言', 'mutes', $name);
    } else {
        getDB()->prepare('DELETE FROM `mutes` WHERE `id` = ?')->execute([$id]);
        admin_log('解除禁言', 'mutes', 'id=' . $id);
    }
    json_out(['ok' => true]);
    break;

  // ============================================================
  //  敏感词
  // ============================================================

  case 'badwords_list':
    require_perm('view');
    $rows = getDB()->query('SELECT * FROM `badwords` ORDER BY id DESC')->fetchAll();
    json_out(['ok' => true, 'rows' => $rows]);
    break;

  case 'badwords_save':
    require_perm('edit');
    $words = (string)($POST['words'] ?? '');
    $list = preg_split('/[\r\n,，、]+/u', $words, -1, PREG_SPLIT_NO_EMPTY);
    $n = 0;
    $st = getDB()->prepare('INSERT IGNORE INTO `badwords` (`word`) VALUES (?)');
    foreach ($list as $w) {
        $w = trim($w);
        if ($w === '') continue;
        if (mb_strlen($w) > 64) continue;
        $st->execute([$w]);
        $n++;
    }
    admin_log('添加敏感词', 'badwords', "$n 个");
    json_out(['ok' => true, 'added' => $n]);
    break;

  case 'badwords_delete':
    require_perm('edit');
    $id = (int)($POST['id'] ?? 0);
    getDB()->prepare('DELETE FROM `badwords` WHERE `id` = ?')->execute([$id]);
    admin_log('删除敏感词', 'badwords', 'id=' . $id);
    json_out(['ok' => true]);
    break;

  // ============================================================
  //  同学账号批量生成 / 重置
  // ============================================================

  case 'classmates_gen':
    require_perm('edit');
    $pdo = getDB();
    $rows = $pdo->query("SELECT `id`,`name`,`username` FROM `classmates` ORDER BY `id`")->fetchAll();
    $chars = 'abcdefghjkmnpqrstuvwxyz23456789';
    $result = [];
    $st = $pdo->prepare('UPDATE `classmates` SET `username`=?, `pwd`=? WHERE `id`=?');
    foreach ($rows as $r) {
        $un = trim((string)$r['username']);
        $isNew = false;
        if ($un === '') {
            // 用 id 保证唯一，避免重名冲突
            $un = 'u' . $r['id'] . substr(str_shuffle($chars), 0, 3);
            $isNew = true;
        }
        $pwd = '';
        for ($i = 0; $i < 6; $i++) $pwd .= $chars[random_int(0, strlen($chars) - 1)];
        $st->execute([$un, password_hash($pwd, PASSWORD_DEFAULT), $r['id']]);
        $result[] = ['id' => $r['id'], 'name' => $r['name'], 'username' => $un, 'pwd' => $pwd, 'new' => $isNew];
    }
    admin_log('生成同学账号', 'classmates', count($result) . ' 人');
    json_out(['ok' => true, 'rows' => $result]);
    break;

  case 'classmates_reset':
    require_perm('edit');
    $ids = $POST['ids'] ?? [];
    if (is_string($ids)) $ids = json_decode($ids, true);
    if (!is_array($ids) || !$ids) json_out(['ok' => false, 'error' => '没有选中项']);
    $ids = array_values(array_filter(array_map('intval', $ids)));
    $in = implode(',', array_fill(0, count($ids), '?'));
    $st = getDB()->prepare("SELECT `id`,`name`,`username` FROM `classmates` WHERE `id` IN ($in)");
    $st->execute($ids);
    $rows = $st->fetchAll();

    $chars = 'abcdefghjkmnpqrstuvwxyz23456789';
    $upd = getDB()->prepare('UPDATE `classmates` SET `pwd`=? WHERE `id`=?');
    $out = [];
    foreach ($rows as $r) {
        $pwd = '';
        for ($i = 0; $i < 6; $i++) $pwd .= $chars[random_int(0, strlen($chars) - 1)];
        $upd->execute([password_hash($pwd, PASSWORD_DEFAULT), $r['id']]);
        $out[] = ['id' => $r['id'], 'name' => $r['name'], 'username' => $r['username'], 'pwd' => $pwd];
    }
    admin_log('重置同学密码', 'classmates', count($out) . ' 人');
    json_out(['ok' => true, 'rows' => $out]);
    break;

  // ============================================================
  //  统计 / 趋势 / 访问量
  // ============================================================

  case 'dashboard':
    require_perm('view');
    $tables = ['classmates','teachers','photos','messages','memories','stats','fortunes','guestbook',
               'capsules','chat_messages','moods','format_messages'];
    $counts = [];
    foreach ($tables as $t) {
        try { $counts[$t] = (int)getDB()->query("SELECT COUNT(*) FROM `$t`")->fetchColumn(); }
        catch (Exception $e) { $counts[$t] = 0; }
    }
    try { $chats = getDB()->query('SELECT * FROM `chat_messages` ORDER BY id DESC LIMIT 10')->fetchAll(); }
    catch (Exception $e) { $chats = []; }
    $cpu = function_exists('sys_getloadavg') ? round(sys_getloadavg()[0] * 100 / 4, 1) : 0;
    $mem = function_exists('memory_get_usage') ? round(memory_get_usage(true) / 1024 / 1024, 1) : 0;
    json_out([
        'ok' => true, 'counts' => $counts, 'chats' => $chats,
        'cpu' => $cpu, 'mem' => $mem, 'php' => PHP_VERSION, 'time' => date('Y-m-d H:i:s'),
    ]);
    break;

  case 'trend':
    require_perm('view');
    $days = min(90, max(7, (int)($POST['days'] ?? 14)));
    $tables = ['classmates' => '同学', 'guestbook' => '留言', 'chat_messages' => '聊天',
               'capsules' => '胶囊', 'photos' => '相册'];
    $out = [];
    foreach ($tables as $t => $label) {
        $map = [];
        try {
            $st = getDB()->query("SELECT DATE(`created_at`) d, COUNT(*) n FROM `$t`
                                  WHERE `created_at` > (NOW() - INTERVAL $days DAY)
                                  GROUP BY DATE(`created_at`)");
            foreach ($st->fetchAll() as $r) $map[$r['d']] = (int)$r['n'];
        } catch (Exception $e) {}
        $series = [];
        for ($i = $days - 1; $i >= 0; $i--) {
            $d = date('Y-m-d', strtotime("-$i day"));
            $series[] = ['day' => $d, 'n' => $map[$d] ?? 0];
        }
        $out[] = ['table' => $t, 'label' => $label, 'series' => $series];
    }
    json_out(['ok' => true, 'days' => $days, 'series' => $out]);
    break;

  case 'visits_stats':
    require_perm('view');
    $days = min(90, max(7, (int)($POST['days'] ?? 14)));
    $daily = []; $pages = []; $today = ['pv' => 0, 'uv' => 0];
    try {
        $st = getDB()->query("SELECT `day`, COUNT(*) pv, COUNT(DISTINCT `ip_hash`) uv FROM `visits`
                              WHERE `day` > (CURDATE() - INTERVAL $days DAY)
                              GROUP BY `day` ORDER BY `day`");
        $daily = $st->fetchAll();
    } catch (Exception $e) {}
    try {
        $pages = getDB()->query("SELECT `page`, COUNT(*) n FROM `visits`
                                 WHERE `day` > (CURDATE() - INTERVAL $days DAY)
                                 GROUP BY `page` ORDER BY n DESC LIMIT 10")->fetchAll();
    } catch (Exception $e) {}
    try {
        $r = getDB()->query("SELECT COUNT(*) pv, COUNT(DISTINCT `ip_hash`) uv FROM `visits` WHERE `day` = CURDATE()")->fetch();
        $today = ['pv' => (int)($r['pv'] ?? 0), 'uv' => (int)($r['uv'] ?? 0)];
    } catch (Exception $e) {}
    json_out(['ok' => true, 'daily' => $daily, 'pages' => $pages, 'today' => $today, 'days' => $days]);
    break;

  // ============================================================
  //  站内通知
  // ============================================================

  case 'notice_list':
    require_perm('view');
    $rows = getDB()->query('SELECT * FROM `admin_notice` ORDER BY `id` DESC LIMIT 50')->fetchAll();
    $unread = (int)getDB()->query('SELECT COUNT(*) FROM `admin_notice` WHERE `is_read` = 0')->fetchColumn();
    json_out(['ok' => true, 'rows' => $rows, 'unread' => $unread]);
    break;

  case 'notice_read':
    require_perm('view');
    $ids = $POST['ids'] ?? [];
    if (is_string($ids)) $ids = json_decode($ids, true);
    if (is_array($ids) && $ids) {
        $ids = array_values(array_filter(array_map('intval', $ids)));
        $in = implode(',', array_fill(0, count($ids), '?'));
        getDB()->prepare("UPDATE `admin_notice` SET `is_read` = 1 WHERE `id` IN ($in)")->execute($ids);
    } else {
        getDB()->query('UPDATE `admin_notice` SET `is_read` = 1');
    }
    json_out(['ok' => true]);
    break;

  // ============================================================
  //  系统诊断
  // ============================================================

  case 'diag':
    require_perm('view');
    $pdo = getDB();
    $checks = [];

    // PHP / 扩展
    $checks[] = ['PHP 版本', PHP_VERSION, version_compare(PHP_VERSION, '7.4', '>=') ? 'ok' : 'warn'];
    foreach (['pdo_mysql', 'mbstring', 'json', 'gd', 'fileinfo', 'openssl'] as $ext) {
        $has = extension_loaded($ext);
        $checks[] = ['扩展 ' . $ext, $has ? '已启用' : '未启用', $has ? 'ok' : ($ext === 'gd' ? 'warn' : 'warn')];
    }

    // 目录可写
    foreach (['uploads', 'assets', ''] as $d) {
        $p = __DIR__ . ($d ? "/$d" : '');
        $w = is_writable($p);
        $checks[] = ['目录可写 ' . ($d ?: '(根)'), $w ? '可写' : '不可写', $w ? 'ok' : 'bad'];
    }

    // 表结构
    $need = array_merge(array_keys(table_meta()),
        ['settings','moods','format_messages','recycle','admins','admin_log','login_try','mutes','visits','admin_notice','badwords']);
    foreach ($need as $t) {
        $ok = mig_has_table($pdo, $t);
        $checks[] = ['数据表 ' . $t, $ok ? '存在' : '缺失', $ok ? 'ok' : 'bad'];
    }

    // 结构版本
    $sv = setting('schema_ver', '0');
    $checks[] = ['结构版本', $sv . ' / ' . SCHEMA_VER, $sv === SCHEMA_VER ? 'ok' : 'warn'];

    // 上传限制
    $checks[] = ['上传上限', ini_get('upload_max_filesize'), 'ok'];
    $checks[] = ['最大执行时间', ini_get('max_execution_time') . ' 秒', 'ok'];

    // 数据量
    $total = 0;
    foreach (['photos','classmates','teachers','messages','memories','guestbook','capsules','chat_messages'] as $t) {
        try { $total += (int)$pdo->query("SELECT COUNT(*) FROM `$t`")->fetchColumn(); } catch (Exception $e) {}
    }
    $checks[] = ['数据总行数', (string)$total, $total > 5000 ? 'warn' : 'ok'];
    $checks[] = ['回收站占用', (int)$pdo->query('SELECT COUNT(*) FROM `recycle`')->fetchColumn() . ' 条', 'ok'];

    // 空间占用（主机面板配额：Web 100MB / 数据库 100MB）
    $fmt = function ($bytes) {
        if ($bytes >= 1048576) return round($bytes / 1048576, 2) . ' MB';
        if ($bytes >= 1024) return round($bytes / 1024, 1) . ' KB';
        return (int)$bytes . ' B';
    };
    $dbBytes = 0;
    try {
        $dbBytes = (int)$pdo->query('SELECT COALESCE(SUM(data_length + index_length),0) FROM information_schema.tables WHERE table_schema = DATABASE()')->fetchColumn();
    } catch (Exception $e) {}
    $dbPct = $dbBytes / 104857600 * 100;
    $checks[] = ['数据库占用（上限 100MB）', $fmt($dbBytes) . '（' . round($dbPct, 1) . '%）', $dbPct >= 90 ? 'bad' : ($dbPct >= 75 ? 'warn' : 'ok')];

    $dirSize = function ($dir) use (&$dirSize) {
        $sum = 0;
        if (!is_dir($dir)) return 0;
        $it = @scandir($dir);
        if (!$it) return 0;
        foreach ($it as $f) {
            if ($f === '.' || $f === '..') continue;
            $p = $dir . '/' . $f;
            if (is_dir($p)) $sum += $dirSize($p); else $sum += (int)@filesize($p);
        }
        return $sum;
    };
    $upBytes = $dirSize(__DIR__ . '/uploads');
    $muBytes = $dirSize(__DIR__ . '/music');
    $checks[] = ['上传照片目录 uploads/', $fmt($upBytes), $upBytes > 80 * 1048576 ? 'warn' : 'ok'];
    $checks[] = ['背景音乐目录 music/', $fmt($muBytes), $muBytes > 80 * 1048576 ? 'warn' : 'ok'];
    $webBytes = $upBytes + $muBytes + $dirSize(__DIR__ . '/assets') + $dirSize(__DIR__ . '/preview');
    $webPct = $webBytes / 104857600 * 100;
    $checks[] = ['网站文件合计（上传+音乐+资源）', $fmt($webBytes) . '（' . round($webPct, 1) . '%）', $webPct >= 85 ? 'bad' : ($webPct >= 70 ? 'warn' : 'ok')];

    // GitHub 自动上传状态（不暴露 Token 内容）
    if (function_exists('gh_config')) {
        $gc = gh_config();
        $checks[] = ['GitHub 自动上传', $gc['pat'] !== '' ? '已配置（照片→' . $gc['repo'] . '，音乐→' . $gc['music_repo'] . '）' : '未配置（照片/音乐仍存本机）', $gc['pat'] !== '' ? 'ok' : 'warn'];
    }

    json_out(['ok' => true, 'checks' => $checks, 'time' => date('Y-m-d H:i:s')]);
    break;

  // ============================================================
  //  设置
  // ============================================================

  case 'settings_get':
    require_perm('view');
    json_out(['ok' => true, 'settings' => [
        'site_title' => setting('site_title'),
        'site_year' => setting('site_year'),
        'site_quote' => setting('site_quote'),
        'graduation_date' => setting('graduation_date'),
        'gate_pwd' => setting('gate_pwd'),
        'admin_pwd' => setting('admin_pwd'),
    ]]);
    break;

  case 'settings_save':
  case 'admin_settings':   // 兼容旧前端
    require_perm('manage');
    $updates = [
        'site_title' => trim($POST['site_title'] ?? ''),
        'site_year' => trim($POST['site_year'] ?? ''),
        'site_quote' => trim($POST['site_quote'] ?? ''),
        'graduation_date' => trim($POST['graduation_date'] ?? ''),
        'gate_pwd' => trim($POST['gate_pwd'] ?? ''),
        'admin_pwd' => trim($POST['admin_pwd'] ?? ''),
    ];
    $st = getDB()->prepare('INSERT INTO `settings` (`key`, `value`) VALUES (?, ?) ON DUPLICATE KEY UPDATE `value` = VALUES(`value`)');
    foreach ($updates as $k => $v) $st->execute([$k, $v]);

    // 管理员密码变了 → 同步默认超管账号
    if ($updates['admin_pwd'] !== '') {
        try {
            getDB()->prepare('UPDATE `admins` SET `password` = ? WHERE `is_default` = 1')
                   ->execute([password_hash($updates['admin_pwd'], PASSWORD_DEFAULT)]);
        } catch (Exception $e) {}
    }
    admin_log('修改设置', 'settings', '');
    json_out(['ok' => true]);
    break;

  // ============================================================
  //  操作日志
  // ============================================================

  case 'logs_list':
    require_perm('view');
    json_out(paged_query('admin_log', $POST['page'] ?? 1, $POST['size'] ?? 30, 'id', 'desc',
                         trim((string)($POST['q'] ?? ''))));
    break;

  case 'logs_clear':
    require_perm('manage');
    $days = (int)($POST['days'] ?? 0);
    if ($days > 0) {
        getDB()->exec("DELETE FROM `admin_log` WHERE `created_at` < (NOW() - INTERVAL $days DAY)");
    } else {
        getDB()->exec('DELETE FROM `admin_log`');
    }
    admin_log('清理日志', 'admin_log', $days ? "保留 $days 天" : '全部清空');
    json_out(['ok' => true]);
    break;

  // ============================================================
  //  【前台】接口 —— 签名保持不变
  // ============================================================

  case 'login_guest':
    $pwd = $POST['pwd'] ?? '';
    $stored = setting('gate_pwd', '');
    if ($stored === '') $stored = '2023';
    if (check_password($pwd, $stored)) {
        // 访客：清掉具体身份（学生/老师），只保留“通过门禁”
        unset($_SESSION['classmate_id'], $_SESSION['teacher_id'], $_SESSION['is_admin']);
        $_SESSION['user_type'] = 'guest';
        $_SESSION['gate_passed'] = true;
        json_out(['ok' => true, 'type' => 'guest']);
    }
    json_out(['ok' => false, 'error' => '密码不对']);
    break;

  case 'data':
    if (empty($_SESSION['gate_passed'])) {
        http_response_code(401);
        json_out(['error' => 'need gate']);
    }
    track_visit('index');

    // 相册：approve 字段可能还不存在（老库），逐级降级
    $photos = [];
    try {
        $photos = getDB()->query('SELECT id,url,title,date,sort_order FROM photos WHERE approved <> 0 OR approved IS NULL ORDER BY sort_order, id')->fetchAll();
    } catch (Exception $e) {
        try { $photos = getDB()->query('SELECT id,url,title,date,sort_order FROM photos ORDER BY sort_order, id')->fetchAll(); }
        catch (Exception $e2) {}
    }

    // 留言：带上回复关系
    $guestbook = [];
    try {
        $guestbook = getDB()->query('SELECT id,name,content,likes,parent_id,reply_to,created_at FROM guestbook WHERE approved = 1 ORDER BY id DESC')->fetchAll();
    } catch (Exception $e) {
        try { $guestbook = getDB()->query('SELECT id,name,content,likes,created_at FROM guestbook WHERE approved = 1 ORDER BY id DESC')->fetchAll(); }
        catch (Exception $e2) {}
    }

    // 签到墙
    $checkins = [];
    try {
        $checkins = getDB()->query('SELECT id,name,year,date,mood,message,created_at FROM checkins ORDER BY date DESC, id DESC LIMIT 300')->fetchAll();
    } catch (Exception $e) {}

    // 投票（含选项与票数）
    $polls = [];
    try {
        $prows = getDB()->query('SELECT id,question,author,multiple,created_at FROM polls ORDER BY id DESC LIMIT 30')->fetchAll();
        if ($prows) {
            $orows = getDB()->query('SELECT id,poll_id,text,votes FROM poll_options ORDER BY id')->fetchAll();
            $byPoll = [];
            foreach ($orows as $o) {
                $byPoll[(int)$o['poll_id']][] = ['id' => (int)$o['id'], 'text' => $o['text'], 'votes' => (int)$o['votes']];
            }
            foreach ($prows as $p) {
                $pid = (int)$p['id'];
                $p['id'] = $pid;
                $p['options'] = $byPoll[$pid] ?? [];
                $polls[] = $p;
            }
        }
    } catch (Exception $e) {}

    // 同学：新版多带一些同学录字段，老库缺列时自动降级
    $classmates = [];
    try {
        $classmates = getDB()->query('SELECT id,name,avatar,role,zodiac,location,motto,quote,birthday,gender,hometown,dream,food,song FROM classmates WHERE status <> 0 ORDER BY sort_order, id')->fetchAll();
    } catch (Exception $e) {
        try { $classmates = getDB()->query('SELECT id,name,avatar,role,zodiac,location,motto,quote FROM classmates WHERE status <> 0 ORDER BY sort_order, id')->fetchAll(); }
        catch (Exception $e2) {}
    }

    // 老师：独立于同学录，只在“老师”板块展示
    $teachers = [];
    try {
        $teachers = getDB()->query('SELECT id,name,subject,title,avatar,motto,quote FROM teachers WHERE status <> 0 ORDER BY sort_order, id')->fetchAll();
    } catch (Exception $e) {}

    // 照片互动：点赞数 / 评论数 / 我点过的
    $photoStats = [];
    $photoLiked = [];
    $who = trim((string)($POST['who'] ?? ''));
    try {
        foreach (getDB()->query('SELECT photo_id, COUNT(*) c FROM photo_likes GROUP BY photo_id') as $r) {
            $photoStats[(int)$r['photo_id']] = ['id' => (int)$r['photo_id'], 'likes' => (int)$r['c'], 'comments' => 0];
        }
    } catch (Exception $e) {}
    try {
        foreach (getDB()->query('SELECT photo_id, COUNT(*) c FROM photo_comments WHERE approved = 1 GROUP BY photo_id') as $r) {
            $pid = (int)$r['photo_id'];
            if (!isset($photoStats[$pid])) $photoStats[$pid] = ['id' => $pid, 'likes' => 0, 'comments' => 0];
            $photoStats[$pid]['comments'] = (int)$r['c'];
        }
    } catch (Exception $e) {}
    if ($who !== '') {
        try {
            $st = getDB()->prepare('SELECT photo_id FROM photo_likes WHERE who = ?');
            $st->execute([$who]);
            foreach ($st->fetchAll() as $r) $photoLiked[] = (int)$r['photo_id'];
        } catch (Exception $e) {}
    }

    json_out([
        'prologue' => [
            'year' => setting('site_year'),
            'title' => setting('site_title'),
            'quote' => setting('site_quote'),
        ],
        'graduationDate' => setting('graduation_date'),
        // 只给前台需要的字段，避免把敏感列（如 pwd）暴露出去
        'photos' => $photos,
        'classmates' => $classmates,
        'teachers' => $teachers,
        'messages' => getDB()->query('SELECT id,author,role,avatar,content FROM messages ORDER BY id')->fetchAll(),
        'memories' => getDB()->query('SELECT id,date,title,type,description,sort_order FROM memories ORDER BY sort_order, id')->fetchAll(),
        'stats' => getDB()->query('SELECT id,icon,num,label FROM stats ORDER BY id')->fetchAll(),
        'fortunes' => getDB()->query('SELECT id,text,tag FROM fortunes ORDER BY id')->fetchAll(),
        'guestbook' => $guestbook,
        'capsules' => getDB()->query('SELECT id,from_who,target,content,unlock_at,created_at FROM capsules ORDER BY id DESC')->fetchAll(),
        'checkins' => $checkins,
        'polls' => $polls,
        'photoStats' => array_values($photoStats),
        'photoLiked' => $photoLiked,
        'settings' => [
            'site_title' => setting('site_title'),
            'site_year' => setting('site_year'),
            'site_quote' => setting('site_quote'),
            'graduation_date' => setting('graduation_date'),
            'class_name' => setting('class_name', ''),
        ],
    ]);
    break;

  case 'add_guestbook':
    if (empty($_SESSION['gate_passed'])) { http_response_code(401); json_out(['error' => 'unauthorized']); }
    $name = trim($POST['name'] ?? '');
    $content = trim($POST['content'] ?? '');
    if (!$name || !$content) json_out(['ok' => false]);
    // 敏感词 → 打码并进待审队列
    list($content, $hit) = filter_text($content);
    list($name, $hit2) = filter_text($name);
    $hit = $hit || $hit2;
    $approved = $hit ? 0 : 1;
    $ipHash = substr(hash('sha256', client_ip() . 'mem_visit_salt'), 0, 32);
    $parent = (int)($POST['parent_id'] ?? 0);
    $replyTo = clean($POST['reply_to'] ?? '');
    try {
        getDB()->prepare('INSERT INTO `guestbook` (name, content, approved, ip_hash, parent_id, reply_to) VALUES (?,?,?,?,?,?)')
               ->execute([$name, $content, $approved, $ipHash, $parent, $replyTo]);
    } catch (Exception $e) {
        try {
            getDB()->prepare('INSERT INTO `guestbook` (name, content, approved, ip_hash) VALUES (?,?,?,?)')
                   ->execute([$name, $content, $approved, $ipHash]);
        } catch (Exception $e2) {
            // 老表结构没有 approved/ip_hash 时再降级
            getDB()->prepare('INSERT INTO `guestbook` (name, content) VALUES (?,?)')->execute([$name, $content]);
        }
    }
    if ($hit) push_notice('guestbook', '有留言命中敏感词，已转待审：' . mb_substr($name, 0, 20));
    else push_notice('guestbook', '收到新留言：' . mb_substr($name, 0, 20));
    json_out(['ok' => true, 'id' => getDB()->lastInsertId(), 'pending' => $hit ? 1 : 0]);
    break;

  case 'add_capsule':
    if (empty($_SESSION['gate_passed'])) { http_response_code(401); json_out(['error' => 'unauthorized']); }
    $from = trim($POST['from_who'] ?? '');
    $target = trim($POST['target'] ?? '');
    $content = trim($POST['content'] ?? '');
    if (!$from || !$target || !$content) json_out(['ok' => false]);
    $unlock = trim($POST['unlock_at'] ?? '');
    if ($unlock !== '' && !preg_match('/^\d{4}-\d{2}-\d{2}/', $unlock)) $unlock = '';
    try {
        if ($unlock !== '') {
            getDB()->prepare('INSERT INTO `capsules` (from_who, target, content, unlock_at) VALUES (?,?,?,?)')
                   ->execute([$from, $target, $content, $unlock]);
        } else {
            getDB()->prepare('INSERT INTO `capsules` (from_who, target, content) VALUES (?,?,?)')
                   ->execute([$from, $target, $content]);
        }
    } catch (Exception $e) {
        getDB()->prepare('INSERT INTO `capsules` (from_who, target, content) VALUES (?,?,?)')
               ->execute([$from, $target, $content]);
    }
    push_notice('capsule', '收到新时光胶囊：' . mb_substr($from, 0, 20));
    json_out(['ok' => true]);
    break;

  case 'like_guestbook':
    if (empty($_SESSION['gate_passed'])) { http_response_code(401); json_out(['error' => 'unauthorized']); }
    $id = (int)($POST['id'] ?? 0);
    getDB()->prepare('UPDATE `guestbook` SET likes = likes + 1 WHERE id = ?')->execute([$id]);
    json_out(['ok' => true]);
    break;

  // ============================================================
  //  【v2 新增】相册上传 / 班级投票 / 活跃榜
  // ============================================================

  case 'photo_upload':
    if (empty($_SESSION['gate_passed'])) { http_response_code(401); json_out(['error' => 'unauthorized']); }
    if (empty($_FILES['file'])) json_out(['ok' => false, 'error' => '没有收到文件']);
    $f = $_FILES['file'];
    if (($f['error'] ?? 1) !== UPLOAD_ERR_OK) json_out(['ok' => false, 'error' => '上传失败']);
    if (($f['size'] ?? 0) > 12 * 1024 * 1024) json_out(['ok' => false, 'error' => '图片不能超过 12MB']);
    $info = @getimagesize($f['tmp_name']);
    if (!$info) json_out(['ok' => false, 'error' => '不是有效的图片']);
    $mimeMap = [IMAGETYPE_JPEG => 'jpg', IMAGETYPE_PNG => 'png', IMAGETYPE_GIF => 'gif', IMAGETYPE_WEBP => 'webp'];
    $ext = $mimeMap[$info[2]] ?? '';
    if ($ext === '') json_out(['ok' => false, 'error' => '只支持 jpg / png / gif / webp']);

    // 优先：加密后自动传到 GitHub 照片仓库（不占主机空间）；未配置密钥/Token 或失败时退回本机 uploads/
    $stored = 'local';
    $ghError = '';
    $url = '';
    if (gh_ready()) {
        $plain = @file_get_contents($f['tmp_name']);
        $keyhex = setting('enc_key', '');
        if ($plain === false || $plain === '') {
            $ghError = '读不到上传文件';
        } else {
            list($gok, $gurl, $gerr) = gh_upload_photo($plain, $ext, $keyhex);
            if ($gok) { $url = $gurl; $stored = 'github'; }
            else { $ghError = $gerr; }
        }
    }
    if ($url === '') {
        $dir = __DIR__ . '/uploads';
        if (!is_dir($dir)) @mkdir($dir, 0755, true);
        if (!is_writable($dir)) json_out(['ok' => false, 'error' => 'uploads 目录不可写，请把权限设为 755']);
        $name = 'p' . date('Ymd_His') . '_' . substr(md5(uniqid('', true)), 0, 8) . '.' . $ext;
        if (!move_uploaded_file($f['tmp_name'], $dir . '/' . $name)) json_out(['ok' => false, 'error' => '保存失败']);
        $url = 'uploads/' . $name;
    }

    $title = clean($POST['title'] ?? '班级照片');
    if ($title === '') $title = '班级照片';
    $date = clean($POST['date'] ?? date('Y-m-d'));
    if (!preg_match('/^\d{4}(-\d{2}-\d{2})?$/', $date)) $date = date('Y-m-d');
    $uploader = clean($POST['uploader'] ?? '');

    try {
        $sort = (int)getDB()->query('SELECT COALESCE(MAX(sort_order),0)+1 FROM photos')->fetchColumn();
        getDB()->prepare('INSERT INTO `photos` (url,title,date,sort_order,uploader,approved) VALUES (?,?,?,?,?,1)')
               ->execute([$url, $title, $date, $sort, $uploader]);
    } catch (Exception $e) {
        try {
            getDB()->prepare('INSERT INTO `photos` (url,title,date) VALUES (?,?,?)')->execute([$url, $title, $date]);
        } catch (Exception $e2) {
            json_out(['ok' => false, 'error' => '写入数据库失败']);
        }
    }
    push_notice('photo', '有新照片上传：' . mb_substr($title, 0, 20));
    json_out(['ok' => true, 'url' => $url, 'storage' => $stored, 'gh_error' => $ghError]);
    break;

  case 'photo_like':
    if (empty($_SESSION['gate_passed'])) { http_response_code(401); json_out(['error' => 'unauthorized']); }
    $pid = (int)($POST['photo_id'] ?? 0);
    $who = clean($POST['who'] ?? '');
    if ($who === '') $who = '匿名';
    if (!$pid) json_out(['ok' => false, 'error' => '参数错误']);
    $pdo = getDB();
    try {
        $st = $pdo->prepare('SELECT id FROM `photo_likes` WHERE photo_id = ? AND who = ?');
        $st->execute([$pid, $who]);
        $hit = $st->fetch();
        if ($hit) {
            $pdo->prepare('DELETE FROM `photo_likes` WHERE id = ?')->execute([(int)$hit['id']]);
            $liked = false;
        } else {
            $pdo->prepare('INSERT INTO `photo_likes` (photo_id, who) VALUES (?,?)')->execute([$pid, $who]);
            $liked = true;
        }
        $st = $pdo->prepare('SELECT COUNT(*) FROM `photo_likes` WHERE photo_id = ?');
        $st->execute([$pid]);
        json_out(['ok' => true, 'liked' => $liked, 'likes' => (int)$st->fetchColumn()]);
    } catch (Exception $e) {
        json_out(['ok' => false, 'error' => '点赞失败']);
    }
    break;

  case 'photo_comments':
    if (empty($_SESSION['gate_passed'])) { http_response_code(401); json_out(['error' => 'unauthorized']); }
    $pid = (int)($POST['photo_id'] ?? 0);
    if (!$pid) json_out(['error' => '参数错误']);
    try {
        $st = getDB()->prepare('SELECT id,name,content,created_at FROM `photo_comments` WHERE photo_id = ? AND approved = 1 ORDER BY id DESC LIMIT 100');
        $st->execute([$pid]);
        json_out($st->fetchAll());
    } catch (Exception $e) {
        json_out([]);
    }
    break;

  case 'photo_comment':
    if (empty($_SESSION['gate_passed'])) { http_response_code(401); json_out(['error' => 'unauthorized']); }
    $pid = (int)($POST['photo_id'] ?? 0);
    $name = clean($POST['name'] ?? '');
    $content = clean($POST['content'] ?? '');
    if (!$pid || $content === '') json_out(['ok' => false, 'error' => '写点什么吧']);
    if ($name === '') $name = '匿名';
    $content = filter_text($content)[0];
    try {
        getDB()->prepare('INSERT INTO `photo_comments` (photo_id, name, content, approved) VALUES (?,?,?,1)')
            ->execute([$pid, mb_substr($name, 0, 50), mb_substr($content, 0, 300)]);
        json_out(['ok' => true, 'id' => (int)getDB()->lastInsertId()]);
    } catch (Exception $e) {
        json_out(['ok' => false, 'error' => '留言失败']);
    }
    break;

  case 'poll_create':
    if (empty($_SESSION['gate_passed'])) { http_response_code(401); json_out(['error' => 'unauthorized']); }
    $q = clean($POST['question'] ?? '');
    $raw = $POST['options'] ?? '[]';
    $opts = is_array($raw) ? $raw : json_decode($raw, true);
    if ($q === '' || !is_array($opts)) json_out(['ok' => false, 'error' => '问题或选项为空']);
    $clean = [];
    foreach ($opts as $o) {
        $t = clean(is_string($o) ? $o : '');
        if ($t !== '') $clean[] = mb_substr($t, 0, 60);
    }
    $clean = array_values(array_unique($clean));
    if (count($clean) < 2) json_out(['ok' => false, 'error' => '至少需要两个选项']);
    if (count($clean) > 8) $clean = array_slice($clean, 0, 8);

    $author = clean($POST['author'] ?? '匿名');
    if ($author === '') $author = '匿名';
    $pdo = getDB();
    try {
        $pdo->prepare('INSERT INTO `polls` (question, author) VALUES (?,?)')
            ->execute([mb_substr($q, 0, 200), mb_substr($author, 0, 50)]);
        $pid = (int)$pdo->lastInsertId();
        $st = $pdo->prepare('INSERT INTO `poll_options` (poll_id, text, votes) VALUES (?,?,0)');
        foreach ($clean as $t) $st->execute([$pid, $t]);
        json_out(['ok' => true, 'id' => $pid]);
    } catch (Exception $e) {
        json_out(['ok' => false, 'error' => '创建失败：' . $e->getMessage()]);
    }
    break;

  case 'poll_vote':
    if (empty($_SESSION['gate_passed'])) { http_response_code(401); json_out(['error' => 'unauthorized']); }
    $pid = (int)($POST['poll_id'] ?? 0);
    $oid = (int)($POST['option_id'] ?? 0);
    $voter = clean($POST['voter'] ?? '');
    if ($voter === '') $voter = '匿名';
    if (!$pid || !$oid) json_out(['ok' => false, 'error' => '参数错误']);
    $pdo = getDB();
    try {
        $st = $pdo->prepare('SELECT poll_id FROM `poll_options` WHERE id = ?');
        $st->execute([$oid]);
        $row = $st->fetch();
        if (!$row || (int)$row['poll_id'] !== $pid) json_out(['ok' => false, 'error' => '选项不存在']);
        $pdo->prepare('INSERT INTO `poll_votes` (poll_id, option_id, voter) VALUES (?,?,?)')
            ->execute([$pid, $oid, mb_substr($voter, 0, 50)]);
        $pdo->prepare('UPDATE `poll_options` SET votes = votes + 1 WHERE id = ?')->execute([$oid]);
        json_out(['ok' => true]);
    } catch (Exception $e) {
        json_out(['ok' => false, 'error' => '你已经投过票了']);
    }
    break;

  case 'leaderboard':
    if (empty($_SESSION['gate_passed'])) { http_response_code(401); json_out(['error' => 'unauthorized']); }
    $score = [];
    $add = function ($name, $n) use (&$score) {
        $name = trim((string)$name);
        if ($name === '') return;
        $score[$name] = ($score[$name] ?? 0) + $n;
    };
    try {
        foreach (getDB()->query('SELECT name, COUNT(*) c FROM `checkins` GROUP BY name') as $r) $add($r['name'], (int)$r['c']);
    } catch (Exception $e) {}
    try {
        foreach (getDB()->query('SELECT name, COUNT(*) c FROM `guestbook` GROUP BY name') as $r) $add($r['name'], (int)$r['c'] * 2);
    } catch (Exception $e) {}
    try {
        foreach (getDB()->query('SELECT name, COUNT(*) c FROM `chat_messages` GROUP BY name') as $r) $add($r['name'], (int)$r['c']);
    } catch (Exception $e) {}
    arsort($score);
    $out = [];
    $i = 0;
    foreach ($score as $name => $n) {
        $out[] = ['name' => $name, 'score' => $n];
        if (++$i >= 20) break;
    }
    json_out($out);
    break;


  case 'chat_send':
    if (empty($_SESSION['gate_passed'])) { http_response_code(401); json_out(['error' => 'unauthorized']); }
    $name = clean($POST['name'] ?? '');
    $msg = clean($POST['msg'] ?? '');
    $to_name = clean($POST['to_name'] ?? ''); // 私聊目标
    if (mb_strlen($name) > 20 || mb_strlen($msg) > 500) json_out(['ok' => false, 'error' => '太长']);
    if (!$name || !$msg) json_out(['ok' => false]);

    $mu = is_muted($name);
    if ($mu) {
        $tip = $mu === 0 ? '永久' : date('Y-m-d H:i', $mu);
        json_out(['ok' => false, 'error' => "你已被禁言（解除时间：{$tip}）"]);
    }
    list($msg, $hit) = filter_text($msg);

    // 解析 @提及：匹配 @张三 @李四
    $mentioned = [];
    if (preg_match_all('/@([\x{4e00}-\x{9fa5}A-Za-z0-9_]{2,20})/u', $msg, $m)) {
        $mentioned = array_unique($m[1]);
    }

    $is_dm = $to_name !== '' ? 1 : 0;
    if ($is_dm) {
        // 私聊：发消息人和接收人互换
        getDB()->prepare('INSERT INTO `chat_messages` (name, message, to_name, is_dm, mentioned_names) VALUES (?, ?, ?, 1, ?)')
            ->execute([$name, $msg, $to_name, json_encode($mentioned, JSON_UNESCAPED_UNICODE)]);
        // 如果接收人也被 @ 了，已经包含在 mentioned 里了
    } else {
        // 公屏
        getDB()->prepare('INSERT INTO `chat_messages` (name, message, mentioned_names) VALUES (?, ?, ?)')
            ->execute([$name, $msg, json_encode($mentioned, JSON_UNESCAPED_UNICODE)]);
    }

    if ($hit) push_notice('chat', '聊天消息命中敏感词（已打码）：' . mb_substr($name, 0, 20));
    json_out(['ok' => true, 'id' => getDB()->lastInsertId(), 'masked' => $hit ? 1 : 0, 'mentioned' => $mentioned, 'is_dm' => $is_dm ? 1 : 0]);
    break;

  case 'chat_poll':
    if (empty($_SESSION['gate_passed'])) { http_response_code(401); json_out(['error' => 'unauthorized']); }
    $after = (int)($_GET['after'] ?? 0);
    $my_name = clean($_GET['name'] ?? $_POST['name'] ?? ''); // 当前用户名字，用于私聊过滤
    $dm_scope = clean($_GET['dm'] ?? ''); // 'dm'=只看私聊 'all'=全部 'public'=公屏(默认)

    if ($dm_scope === 'dm') {
        if ($my_name === '') { json_out([]); }
        $rows = getDB()->prepare('SELECT id, name, message, to_name, is_dm, mentioned_names, recalled, created_at
            FROM chat_messages WHERE id > ? AND is_dm = 1 AND recalled = 0 AND (to_name = ? OR name = ?)
            ORDER BY id DESC LIMIT 100');
        $rows->execute([$after, $my_name, $my_name]);
    } elseif ($dm_scope === 'all') {
        if ($my_name === '') {
            $rows = getDB()->prepare('SELECT id, name, message, to_name, is_dm, mentioned_names, recalled, created_at
                FROM chat_messages WHERE id > ? AND recalled = 0 AND is_dm = 0 ORDER BY id DESC LIMIT 100');
            $rows->execute([$after]);
        } else {
            $rows = getDB()->prepare('SELECT id, name, message, to_name, is_dm, mentioned_names, recalled, created_at
                FROM chat_messages WHERE id > ? AND recalled = 0 AND (is_dm = 0 OR to_name = ? OR name = ?)
                ORDER BY id DESC LIMIT 100');
            $rows->execute([$after, $my_name, $my_name]);
        }
    } else {
        $rows = getDB()->prepare('SELECT id, name, message, to_name, is_dm, mentioned_names, recalled, created_at
            FROM chat_messages WHERE id > ? AND recalled = 0 AND is_dm = 0 ORDER BY id DESC LIMIT 100');
        $rows->execute([$after]);
    }

    $list = $rows->fetchAll();
    // 给每条消息加一个 mentioned_me 标记
    if ($my_name !== '') {
        foreach ($list as &$r) {
            $r['mentioned'] = 0;
            $mn = json_decode($r['mentioned_names'] ?? '', true);
            if (is_array($mn) && in_array($my_name, $mn)) $r['mentioned'] = 1;
        }
        unset($r);
    }
    json_out($list);
    break;

  case 'chat_unread':
    if (empty($_SESSION['gate_passed'])) { http_response_code(401); json_out(['error' => 'unauthorized']); }
    $my_name = clean($POST['name'] ?? $_GET['name'] ?? '');
    if (!$my_name) json_out(['dm' => 0, 'mention' => 0]);
    // 私聊未读：发给我的且不是我发的
    $st = getDB()->prepare('SELECT COUNT(*) FROM chat_messages WHERE is_dm = 1 AND to_name = ? AND name != ?');
    $st->execute([$my_name, $my_name]);
    $dm = (int)$st->fetchColumn();
    // @ 提及未读：任何包含我名字的提及
    $all = getDB()->query('SELECT id, mentioned_names FROM chat_messages WHERE mentioned_names IS NOT NULL AND mentioned_names != ""')->fetchAll();
    $mention = 0;
    foreach ($all as $r) {
        $mn = json_decode($r['mentioned_names'], true);
        if (is_array($mn) && in_array($my_name, $mn)) $mention++;
    }
    json_out(['dm' => $dm, 'mention' => $mention, 'total' => $dm + $mention]);
    break;

  // =============== 背景音乐管理（管理员） ===============

  case 'bgm_list':
    require_perm('view');
    $rows = getDB()->query('SELECT * FROM music_bgm ORDER BY sort_order ASC, id ASC')->fetchAll();
    json_out($rows);
    break;

  case 'bgm_upload':
    require_perm('edit');
    if (empty($_FILES['file'])) json_out(['ok' => false, 'error' => '没传文件']);
    $f = $_FILES['file'];
    if ($f['error'] !== UPLOAD_ERR_OK) json_out(['ok' => false, 'error' => '上传失败 ' . $f['error']]);
    $ext = strtolower(pathinfo($f['name'], PATHINFO_EXTENSION));
    if (!in_array($ext, ['mp3', 'ogg', 'wav', 'm4a'])) json_out(['ok' => false, 'error' => '只支持 mp3/ogg/wav/m4a']);
    if ($f['size'] > 20 * 1024 * 1024) json_out(['ok' => false, 'error' => '文件不能超过 20MB']);

    // 优先：传到 GitHub 音乐仓库（memory-yearbook-music）走 jsDelivr，不占主机空间；失败退回本机 music/
    $stored = 'local';
    $ghError = '';
    $filename = '';
    $safeName = preg_replace('/[^a-zA-Z0-9_\-\u4e00-\u9fa5]/u', '', pathinfo($f['name'], PATHINFO_FILENAME));
    if (gh_ready()) {
        $bytes = @file_get_contents($f['tmp_name']);
        if ($bytes === false || $bytes === '') {
            $ghError = '读不到上传文件';
        } else {
            list($gok, $gurl, $gerr) = gh_upload_music($bytes, $ext, $safeName);
            if ($gok) { $filename = $gurl; $stored = 'github'; }
            else { $ghError = $gerr; }
        }
    }
    if ($filename === '') {
        $musicDir = __DIR__ . '/music';
        if (!is_dir($musicDir)) @mkdir($musicDir, 0755, true);
        $filename = ($safeName ?: 'bgm_' . time()) . '_' . substr(md5(uniqid('', true)), 0, 6) . '.' . $ext;
        $target = $musicDir . '/' . $filename;
        if (!move_uploaded_file($f['tmp_name'], $target)) json_out(['ok' => false, 'error' => '保存失败']);
    }

    $title = clean($POST['title'] ?? pathinfo($f['name'], PATHINFO_FILENAME));
    $start = (int)($POST['start_hour'] ?? 6);
    $end   = (int)($POST['end_hour'] ?? 18);
    $label = clean($POST['time_label'] ?? '白天');
    $isDef = (int)($POST['is_default'] ?? 0);
    $sort  = (int)($POST['sort_order'] ?? 0);

    $st = getDB()->prepare('INSERT INTO music_bgm (title, filename, start_hour, end_hour, time_label, is_default, sort_order) VALUES (?,?,?,?,?,?,?)');
    $st->execute([$title, $filename, max(0, min(23, $start)), max(0, min(23, $end)), $label, $isDef, $sort]);
    json_out(['ok' => true, 'id' => getDB()->lastInsertId(), 'filename' => $filename, 'storage' => $stored, 'gh_error' => $ghError]);
    break;

  case 'bgm_update':
    require_perm('edit');
    $id = (int)($POST['id'] ?? 0);
    $title = clean($POST['title'] ?? '');
    $start = (int)($POST['start_hour'] ?? 6);
    $end   = (int)($POST['end_hour'] ?? 18);
    $label = clean($POST['time_label'] ?? '白天');
    $isDef = (int)($POST['is_default'] ?? 0);
    $sort  = (int)($POST['sort_order'] ?? 0);
    if ($id <= 0) json_out(['ok' => false]);
    $st = getDB()->prepare('UPDATE music_bgm SET title=?, start_hour=?, end_hour=?, time_label=?, is_default=?, sort_order=? WHERE id=?');
    $st->execute([$title, max(0, min(23, $start)), max(0, min(23, $end)), $label, $isDef, $sort, $id]);
    json_out(['ok' => true]);
    break;

  case 'bgm_delete':
    require_perm('edit');
    $id = (int)($POST['id'] ?? 0);
    if ($id <= 0) json_out(['ok' => false]);
    $st = getDB()->prepare('SELECT filename FROM music_bgm WHERE id=?');
    $st->execute([$id]);
    $row = $st->fetch();
    if ($row) {
        if (strpos((string)$row['filename'], 'http') !== 0) {
            $file = __DIR__ . '/music/' . basename($row['filename']);
            if (file_exists($file)) @unlink($file);
        }
        getDB()->prepare('DELETE FROM music_bgm WHERE id=?')->execute([$id]);
        admin_log('删除BGM', 'music_bgm', $row['filename']);
    }
    json_out(['ok' => true]);
    break;

  case 'bgm_pick':
    // 前台调用：根据当前时间返回应该播的歌曲（公开，不需要登录，但 gate_passed 更好）
    $hour = (int)($_GET['hour'] ?? date('G'));
    // 先找时段匹配的
    $st = getDB()->prepare('SELECT * FROM music_bgm WHERE start_hour <= ? AND end_hour > ? ORDER BY sort_order ASC, id ASC LIMIT 1');
    $st->execute([$hour, $hour]);
    $row = $st->fetch();
    if (!$row) {
        // 找默认
        $st = getDB()->query('SELECT * FROM music_bgm WHERE is_default = 1 ORDER BY sort_order ASC LIMIT 1');
        $row = $st->fetch();
    }
    if (!$row) {
        // 最后兜底：随便取一条
        $st = getDB()->query('SELECT * FROM music_bgm ORDER BY sort_order ASC, id ASC LIMIT 1');
        $row = $st->fetch();
    }
    if (!$row) json_out(null);
    $fn = (string)$row['filename'];
    $row['url'] = (strpos($fn, 'http') === 0) ? $fn : ('music/' . $fn);
    unset($row['filename']); // 别暴露原始文件名
    json_out($row);
    break;

  // =============== 在线心跳 ===============
  case 'heartbeat':
    if (empty($_SESSION['gate_passed'])) { http_response_code(401); json_out(['error' => 'unauthorized']); }
    $name = clean($_POST['name'] ?? $_GET['name'] ?? '');
    $page = clean($_POST['page'] ?? '');
    if (!$name) json_out(['ok' => false]);
    $ts = time();
    $st = getDB()->prepare('INSERT INTO classmate_online (name, heartbeat, last_page) VALUES (?,?,?)
        ON DUPLICATE KEY UPDATE heartbeat=?, last_page=?');
    $st->execute([$name, $ts, $page, $ts, $page]);
    json_out(['ok' => true]);
    break;

  case 'online_list':
    // 查 2 分钟内活跃的同学
    $since = time() - 120;
    $rows = getDB()->prepare('SELECT name, last_page FROM classmate_online WHERE heartbeat >= ? ORDER BY heartbeat DESC');
    $rows->execute([$since]);
    json_out($rows->fetchAll());
    break;

  // =============== 聊天撤回 ===============
  case 'chat_recall':
    if (empty($_SESSION['gate_passed'])) { http_response_code(401); json_out(['error' => 'unauthorized']); }
    $id = (int)($POST['id'] ?? 0);
    $name = clean($POST['name'] ?? '');
    if ($id <= 0 || !$name) json_out(['ok' => false]);
    $row = getDB()->prepare('SELECT * FROM chat_messages WHERE id=? LIMIT 1');
    $row->execute([$id]);
    $m = $row->fetch();
    if (!$m || $m['name'] !== $name) json_out(['ok' => false, 'error' => '不是你发的']);
    // 5 分钟内可撤回
    if (time() - strtotime($m['created_at']) > 300) json_out(['ok' => false, 'error' => '超过 5 分钟了']);
    getDB()->prepare('UPDATE chat_messages SET recalled=1, recalled_at=NOW() WHERE id=?')->execute([$id]);
    json_out(['ok' => true]);
    break;

  // =============== 聊天已读 ===============
  case 'chat_mark_read':
    if (empty($_SESSION['gate_passed'])) { http_response_code(401); json_out(['error' => 'unauthorized']); }
    $reader = clean($POST['reader'] ?? $_GET['reader'] ?? '');
    $msgIds = $POST['ids'] ?? $_GET['ids'] ?? '';
    if (!$reader || !$msgIds) json_out(['ok' => true]);
    $ids = array_map('intval', explode(',', $msgIds));
    if (!$ids) json_out(['ok' => true]);
    $st = getDB()->prepare('INSERT IGNORE INTO chat_reads (reader, message_id) VALUES (?, ?)');
    foreach ($ids as $mid) $st->execute([$reader, $mid]);
    json_out(['ok' => true]);
    break;

  case 'chat_read_by':
    $msgId = (int)($_GET['id'] ?? 0);
    if ($msgId <= 0) json_out([]);
    $rows = getDB()->prepare('SELECT reader FROM chat_reads WHERE message_id=?');
    $rows->execute([$msgId]);
    json_out(array_column($rows->fetchAll(), 'reader'));
    break;

  // =============== 签到墙 ===============
  case 'checkin_list':
    $year = (int)($_GET['year'] ?? date('Y'));
    $rows = getDB()->prepare('SELECT * FROM checkins WHERE year=? ORDER BY date DESC, id DESC LIMIT 200');
    $rows->execute([$year]);
    json_out($rows->fetchAll());
    break;

  case 'checkin_add':
    if (empty($_SESSION['gate_passed'])) { http_response_code(401); json_out(['error' => 'unauthorized']); }
    $name = clean($POST['name'] ?? '');
    $date = clean($POST['date'] ?? date('Y-m-d'));
    $mood = clean($POST['mood'] ?? '');
    $msg = clean($POST['message'] ?? '');
    if (!$name) json_out(['ok' => false]);
    getDB()->prepare('INSERT INTO checkins (name, year, date, mood, message) VALUES (?,?,?,?,?)')
      ->execute([$name, date('Y', strtotime($date)), $date, $mood, mb_substr($msg, 0, 300)]);
    json_out(['ok' => true]);
    break;

  case 'checkin_stats':
    $year = (int)($_GET['year'] ?? date('Y'));
    $st = getDB()->prepare('SELECT COUNT(*) n, COUNT(DISTINCT name) people FROM checkins WHERE year=?');
    $st->execute([$year]);
    $row = $st->fetch();
    json_out(['total' => (int)$row['n'], 'people' => (int)$row['people']]);
    break;

  // =============== 生日提醒 ===============
  case 'birthday_today':
    $day = date('m-d');
    $rows = getDB()->query("SELECT id, name, birthday, role FROM classmates WHERE SUBSTRING(birthday,6) = '$day' OR SUBSTRING(birthday,6) LIKE '$day%'")->fetchAll();
    json_out($rows);
    break;

  case 'birthday_upcoming':
    // 未来 7 天内生日
    $list = [];
    for ($i = 1; $i <= 7; $i++) {
      $d = date('m-d', strtotime("+$i days"));
      $rows = getDB()->query("SELECT id, name, birthday, role FROM classmates WHERE birthday != '' AND SUBSTRING(birthday,6) LIKE '$d%'")->fetchAll();
      foreach ($rows as $r) {
        $r['days_left'] = $i;
        $list[] = $r;
      }
    }
    json_out($list);
    break;

  // =============== 毕业纪念日 ===============
  case 'anniversary':
    $gradDate = setting('graduation_date', ''); // 格式 2027-06-15
    $year = date('Y');
    if (!$gradDate) json_out(['graduation_year' => null, 'days_left' => null]);
    $ts = strtotime($gradDate);
    if (!$ts) json_out(['graduation_year' => date('Y', $ts), 'days_left' => null]);
    $gradYear = (int)date('Y', $ts);
    $targetThisYear = strtotime("$year-" . date('m-d', $ts));
    if ($targetThisYear >= time()) {
      $daysLeft = ceil(($targetThisYear - time()) / 86400);
      $isToday = date('m-d', $ts) === date('m-d');
      json_out(['graduation_year' => $gradYear, 'days_left' => $daysLeft,
        'is_anniversary' => $isToday, 'years' => $year - $gradYear]);
    } else {
      // 今年过了，看明年
      $nextYear = $year + 1;
      $nextTs = strtotime("$nextYear-" . date('m-d', $ts));
      $daysLeft = ceil(($nextTs - time()) / 86400);
      json_out(['graduation_year' => $gradYear, 'days_left' => $daysLeft,
        'is_anniversary' => false, 'years' => $year - $gradYear, 'next_year' => $nextYear]);
    }
    break;

  // ------------------------------------------------------------
  //  用户体系：admin（admins）/ student（classmates）/ teacher（teachers）
  //  三张表、三套登录、三套资料，身份互斥，不会混在一起
  // ------------------------------------------------------------

  case 'classmate_login':   // 学生登录：姓名 + 密码
    $name = clean($POST['name'] ?? '');
    $pwd = $POST['pwd'] ?? '';
    $stmt = getDB()->prepare('SELECT * FROM classmates WHERE name = ? LIMIT 1');
    $stmt->execute([$name]);
    $u = $stmt->fetch();
    if (!$u) json_out(['ok' => false, 'error' => '没这个人']);
    if (isset($u['status']) && (int)$u['status'] === 0) json_out(['ok' => false, 'error' => '该同学账号已停用']);
    $storedPwd = $u['pwd'] ?? '';
    if (empty($storedPwd)) {
        if (strlen($pwd) < 4) json_out(['ok' => false, 'error' => '密码至少4位']);
        getDB()->prepare('UPDATE classmates SET pwd = ? WHERE id = ?')->execute([password_hash($pwd, PASSWORD_DEFAULT), $u['id']]);
        $_SESSION['classmate_id'] = $u['id'];
        $_SESSION['user_type'] = 'student';
        unset($_SESSION['teacher_id'], $_SESSION['is_admin']);
        $_SESSION['gate_passed'] = true;
        json_out(['ok' => true, 'type' => 'student', 'user' => ['id' => $u['id'], 'name' => $u['name']], 'first' => true]);
    }
    if (check_password($pwd, $storedPwd)) {
        $_SESSION['classmate_id'] = $u['id'];
        $_SESSION['user_type'] = 'student';
        unset($_SESSION['teacher_id'], $_SESSION['is_admin']);
        $_SESSION['gate_passed'] = true;
        json_out(['ok' => true, 'type' => 'student', 'user' => ['id' => $u['id'], 'name' => $u['name']]]);
    }
    json_out(['ok' => false, 'error' => '密码不对']);
    break;

  case 'teacher_login':     // 老师登录：姓名或教师账号 + 密码（独立于学生）
    $name = clean($POST['name'] ?? '');
    $pwd = $POST['pwd'] ?? '';
    $stmt = getDB()->prepare('SELECT * FROM teachers WHERE name = ? OR (username <> \'\' AND username = ?) LIMIT 1');
    $stmt->execute([$name, $name]);
    $u = $stmt->fetch();
    if (!$u) json_out(['ok' => false, 'error' => '没这位老师']);
    if (isset($u['status']) && (int)$u['status'] === 0) json_out(['ok' => false, 'error' => '该老师账号已停用']);
    $storedPwd = $u['pwd'] ?? '';
    if (empty($storedPwd)) {
        if (strlen($pwd) < 4) json_out(['ok' => false, 'error' => '密码至少4位']);
        getDB()->prepare('UPDATE teachers SET pwd = ?, last_login = NOW() WHERE id = ?')->execute([password_hash($pwd, PASSWORD_DEFAULT), $u['id']]);
        $_SESSION['teacher_id'] = $u['id'];
        $_SESSION['user_type'] = 'teacher';
        unset($_SESSION['classmate_id'], $_SESSION['is_admin']);
        $_SESSION['gate_passed'] = true;
        json_out(['ok' => true, 'type' => 'teacher', 'user' => ['id' => $u['id'], 'name' => $u['name']], 'first' => true]);
    }
    if (check_password($pwd, $storedPwd)) {
        $_SESSION['teacher_id'] = $u['id'];
        $_SESSION['user_type'] = 'teacher';
        unset($_SESSION['classmate_id'], $_SESSION['is_admin']);
        $_SESSION['gate_passed'] = true;
        try { getDB()->prepare('UPDATE teachers SET last_login = NOW() WHERE id = ?')->execute([$u['id']]); } catch (Exception $e) {}
        json_out(['ok' => true, 'type' => 'teacher', 'user' => ['id' => $u['id'], 'name' => $u['name']]]);
    }
    json_out(['ok' => false, 'error' => '密码不对']);
    break;

  case 'my_profile':
    if (!empty($_SESSION['teacher_id'])) {
        $stmt = getDB()->prepare('SELECT id,name,username,subject,title,avatar,motto,quote FROM teachers WHERE id = ?');
        $stmt->execute([$_SESSION['teacher_id']]);
        json_out(['ok' => true, 'type' => 'teacher', 'user' => $stmt->fetch()]);
    }
    if (empty($_SESSION['classmate_id'])) json_out(['ok' => false]);
    $stmt = getDB()->prepare('SELECT id,name,username,avatar,role,zodiac,location,motto,quote,birthday,gender,hometown,qq,wechat,dream,food,song,status,sort_order FROM classmates WHERE id = ?');
    $stmt->execute([$_SESSION['classmate_id']]);
    json_out(['ok' => true, 'type' => 'student', 'user' => $stmt->fetch()]);
    break;

  case 'update_my_profile':
    // 学生 / 老师本人补充资料；字数超过阈值先进入审批队列，管理员通过后才生效
    $PROFILE_REVIEW_CHARS = 300;
    if (!empty($_SESSION['teacher_id'])) {
        $userType = 'teacher'; $uid = (int)$_SESSION['teacher_id'];
        $fields = ['subject','title','avatar','motto','quote'];
        $nameStmt = getDB()->prepare('SELECT name FROM teachers WHERE id = ?'); $nameStmt->execute([$uid]);
        $uname = (string)$nameStmt->fetchColumn();
    } elseif (!empty($_SESSION['classmate_id'])) {
        $userType = 'student'; $uid = (int)$_SESSION['classmate_id'];
        $fields = ['avatar','role','zodiac','location','motto','quote','birthday','gender','hometown','qq','wechat','dream','food','song'];
        $nameStmt = getDB()->prepare('SELECT name FROM classmates WHERE id = ?'); $nameStmt->execute([$uid]);
        $uname = (string)$nameStmt->fetchColumn();
    } else {
        json_out(['ok' => false, 'error' => '请先登录']);
    }
    $data = []; $chars = 0;
    foreach ($fields as $f) {
        if (isset($POST[$f])) { $v = clean($POST[$f]); $data[$f] = $v; $chars += mb_strlen($v, 'UTF-8'); }
    }
    if (!$data) json_out(['ok' => false]);
    if ($chars > $PROFILE_REVIEW_CHARS) {
        try {
            getDB()->prepare("DELETE FROM profile_pending WHERE user_type = ? AND user_id = ? AND status = 'pending'")->execute([$userType, $uid]);
            getDB()->prepare('INSERT INTO profile_pending (user_type, user_id, user_name, data, chars) VALUES (?,?,?,?,?)')
                ->execute([$userType, $uid, $uname, json_encode($data, JSON_UNESCAPED_UNICODE), $chars]);
            json_out(['ok' => true, 'pending' => true, 'message' => '内容较多（' . $chars . ' 字），已提交管理员审批，通过后生效']);
        } catch (Exception $e) {
            json_out(['ok' => false, 'error' => '提交审批失败']);
        }
    }
    $table = $userType === 'teacher' ? 'teachers' : 'classmates';
    $set = []; $vals = [];
    foreach ($data as $f => $v) { $set[] = "`$f` = ?"; $vals[] = $v; }
    $vals[] = $uid;
    getDB()->prepare("UPDATE `$table` SET " . implode(',', $set) . ' WHERE id = ?')->execute($vals);
    json_out(['ok' => true, 'pending' => false]);
    break;

  // ---------- 资料审批（管理员） ----------
  case 'profile_pending_list':
    require_perm('view');
    $rows = getDB()->query("SELECT * FROM profile_pending WHERE status = 'pending' ORDER BY id DESC LIMIT 200")->fetchAll();
    $out = [];
    foreach ($rows as $r) {
        $d = json_decode((string)$r['data'], true) ?: [];
        $cur = [];
        try {
            $tb = $r['user_type'] === 'teacher' ? 'teachers' : 'classmates';
            $st = getDB()->prepare("SELECT * FROM `$tb` WHERE id = ?");
            $st->execute([$r['user_id']]);
            $cur = $st->fetch() ?: [];
        } catch (Exception $e) {}
        $out[] = [
            'id' => (int)$r['id'], 'user_type' => $r['user_type'], 'user_id' => (int)$r['user_id'],
            'user_name' => $r['user_name'], 'data' => $d, 'old' => $cur,
            'chars' => (int)$r['chars'], 'created_at' => $r['created_at'],
        ];
    }
    json_out(['ok' => true, 'rows' => $out]);
    break;

  case 'profile_pending_review':
    require_perm('edit');
    $action = ($POST['act'] ?? '') === 'reject' ? 'reject' : 'approve';
    $ids = [];
    if (!empty($POST['ids'])) { $tmp = json_decode((string)$POST['ids'], true); if (is_array($tmp)) $ids = array_map('intval', $tmp); }
    if (!empty($POST['id'])) $ids[] = (int)$POST['id'];
    $ids = array_values(array_unique(array_filter($ids)));
    if (!$ids) json_out(['ok' => false, 'error' => '没有选中记录']);
    $allow = [
        'teacher' => ['subject','title','avatar','motto','quote'],
        'student' => ['avatar','role','zodiac','location','motto','quote','birthday','gender','hometown','qq','wechat','dream','food','song'],
    ];
    $done = 0;
    foreach ($ids as $id) {
        $st = getDB()->prepare('SELECT * FROM profile_pending WHERE id = ?');
        $st->execute([$id]); $row = $st->fetch();
        if (!$row || $row['status'] !== 'pending') continue;
        if ($action === 'approve') {
            $d = json_decode((string)$row['data'], true) ?: [];
            $ut = $row['user_type'] === 'teacher' ? 'teacher' : 'student';
            $set = []; $vals = [];
            foreach ($allow[$ut] as $f) {
                if (array_key_exists($f, $d)) { $set[] = "`$f` = ?"; $vals[] = $d[$f]; }
            }
            if ($set) {
                $tb = $ut === 'teacher' ? 'teachers' : 'classmates';
                $vals[] = (int)$row['user_id'];
                getDB()->prepare("UPDATE `$tb` SET " . implode(',', $set) . ' WHERE id = ?')->execute($vals);
            }
        }
        getDB()->prepare('UPDATE profile_pending SET status = ?, reviewed_at = NOW(), reviewed_by = ? WHERE id = ?')
            ->execute([$action === 'approve' ? 'approved' : 'rejected', $_SESSION['admin_user'] ?? 'admin', $id]);
        $done++;
    }
    admin_log($action === 'approve' ? '通过资料审批' : '驳回资料审批', 'profile_pending', $done . ' 条');
    json_out(['ok' => true, 'done' => $done]);
    break;

  case 'mood_list':
    if (empty($_SESSION['gate_passed'])) { http_response_code(401); json_out(['error' => 'unauthorized']); }
    json_out(getDB()->query('SELECT id,text,tag,created_at FROM moods ORDER BY id DESC LIMIT 100')->fetchAll());
    break;

  case 'mood_send':
    if (empty($_SESSION['gate_passed'])) { http_response_code(401); json_out(['error' => 'unauthorized']); }
    $text = clean($POST['text'] ?? '');
    $tag = clean($POST['tag'] ?? '');
    if (mb_strlen($text) > 500 || !$text) json_out(['ok' => false]);
    list($text, $hit) = filter_text($text);
    getDB()->prepare('INSERT INTO moods (text, tag) VALUES (?, ?)')->execute([$text, $tag]);
    if ($hit) push_notice('mood', '心情日记命中敏感词（已打码）');
    json_out(['ok' => true]);
    break;

  case 'format_list':
    if (empty($_SESSION['gate_passed'])) { http_response_code(401); json_out(['error' => 'unauthorized']); }
    json_out(getDB()->query('SELECT id,name,text,created_at FROM format_messages ORDER BY id DESC LIMIT 100')->fetchAll());
    break;

  case 'format_send':
    if (empty($_SESSION['gate_passed'])) { http_response_code(401); json_out(['error' => 'unauthorized']); }
    $name = clean($POST['name'] ?? '匿名');
    $text = clean($POST['text'] ?? '');
    if (mb_strlen($text) > 500 || !$text) json_out(['ok' => false]);
    list($text, $hit) = filter_text($text);
    getDB()->prepare('INSERT INTO format_messages (name, text) VALUES (?, ?)')->execute([$name, $text]);
    if ($hit) push_notice('format', '格式化消息命中敏感词（已打码）');
    json_out(['ok' => true]);
    break;

  // ============================================================
  //  【兼容】旧版 admin.php 接口
  //     保留是因为浏览器可能还缓存着旧页面，避免直接崩
  // ============================================================

  case 'admin_list':
    require_perm('view');
    $out = [];
    foreach (['photos','classmates','teachers','messages','memories','stats','fortunes','guestbook','capsules'] as $t) {
        $out[$t] = getDB()->query("SELECT * FROM `$t` ORDER BY id")->fetchAll();
    }
    $out['settings'] = [
        'site_title' => setting('site_title'), 'site_year' => setting('site_year'),
        'site_quote' => setting('site_quote'), 'graduation_date' => setting('graduation_date'),
        'gate_pwd' => setting('gate_pwd'), 'admin_pwd' => setting('admin_pwd'),
    ];
    json_out($out);
    break;

  case 'admin_bulk_save':
    // 兼容旧版批量导入（新前端已改用 save/bulk 组合）
    require_perm('edit');
    $table = $POST['table'] ?? '';
    $rows  = json_decode($POST['rows'] ?? '[]', true);
    $colsOk = table_cols($table);
    if ($colsOk === null) json_out(['ok' => false, 'error' => '不支持的表']);
    if (!is_array($rows) || !$rows) json_out(['ok' => false, 'error' => '没有数据行']);

    $required = table_required($table);
    $intCols = ['sort_order', 'num', 'approved', 'status', 'likes'];
    $imported = 0; $failed = [];
    foreach ($rows as $i => $row) {
        $lineNo = $i + 2;
        if (!is_array($row)) { $failed[] = "第{$lineNo}行: 格式错误"; continue; }
        $data = [];
        foreach ($colsOk as $c) {
            if (!array_key_exists($c, $row)) continue;
            $v = is_scalar($row[$c]) ? trim((string)$row[$c]) : '';
            if (in_array($c, $intCols, true)) $v = ($v === '') ? 0 : (int)$v;
            $data[$c] = $v;
        }
        $miss = [];
        foreach ($required as $r) if (!isset($data[$r]) || $data[$r] === '') $miss[] = $r;
        if ($miss) { $failed[] = "第{$lineNo}行: 缺少必填 " . implode('/', $miss); continue; }
        if (!$data) { $failed[] = "第{$lineNo}行: 没有可写入的列"; continue; }
        try {
            $cols = array_keys($data);
            $cl = implode(',', array_map(fn($c) => "`$c`", $cols));
            $ph = implode(',', array_fill(0, count($cols), '?'));
            getDB()->prepare("INSERT INTO `$table` ($cl) VALUES ($ph)")->execute(array_values($data));
            $imported++;
        } catch (Throwable $e) {
            $failed[] = "第{$lineNo}行: " . $e->getMessage();
        }
    }
    json_out(['ok' => true, 'imported' => $imported, 'failed' => array_slice($failed, 0, 30), 'failed_total' => count($failed)]);
    break;

  case 'admin_import_csv':
    require_perm('edit');
    if (!isset($_FILES['csv']['tmp_name'])) json_out(['ok' => false, 'error' => '没传文件']);
    $handle = fopen($_FILES['csv']['tmp_name'], 'r');
    $imported = 0; $first = true;
    while (($row = fgetcsv($handle)) !== false) {
        if ($first) { $first = false; continue; }
        if (empty($row[0])) continue;
        getDB()->prepare('INSERT INTO classmates (name, avatar, role, zodiac, location, motto, quote) VALUES (?,?,?,?,?,?,?)')
               ->execute([trim($row[0]), trim($row[1] ?? ''), trim($row[2] ?? ''), trim($row[3] ?? ''),
                          trim($row[4] ?? ''), trim($row[5] ?? ''), trim($row[6] ?? '')]);
        $imported++;
    }
    fclose($handle);
    json_out(['ok' => true, 'imported' => $imported]);
    break;

  default:
    http_response_code(404);
    json_out(['error' => 'not found', 'action' => $action]);
}

} catch (Throwable $e) {
    // 任何未捕获的异常：返回 JSON 错误而不是 500 白屏
    http_response_code(500);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode([
        'error' => '服务器内部错误',
        'detail' => $e->getMessage(),
        'file' => basename($e->getFile()),
        'line' => $e->getLine()
    ], JSON_UNESCAPED_UNICODE);
}
