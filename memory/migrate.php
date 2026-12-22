<?php
/**
 * 数据库自迁移 —— 幂等，可重复执行
 *
 * 设计要点：
 * 1. 用 settings.schema_ver 做版本闸门，版本一致就完全跳过（零开销）；
 * 2. 建表用 CREATE TABLE IF NOT EXISTS；
 * 3. 加列用 information_schema 检测后再 ALTER
 *    （MySQL 5.7/8.0 不支持 ADD COLUMN IF NOT EXISTS，只有 MariaDB 支持，所以必须手动检测）；
 * 4. 所有步骤独立 try/catch，某一项失败不影响其余项，也不会把接口带崩。
 *
 * 由 api.php 自动调用；也可直接浏览器访问 migrate.php 查看执行报告。
 */
require_once __DIR__ . '/config.php';

// 改动结构时把这个版本号 +1，部署后首次访问即自动升级
define('SCHEMA_VER', '10');

// ============ 探测工具 ============

function mig_has_table($pdo, $t) {
    try { $pdo->query("SELECT 1 FROM `$t` LIMIT 1"); return true; }
    catch (Exception $e) { return false; }
}

function mig_has_column($pdo, $t, $c) {
    try {
        $st = $pdo->prepare(
            'SELECT COUNT(*) FROM information_schema.columns
             WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?'
        );
        $st->execute([$t, $c]);
        return (int)$st->fetchColumn() > 0;
    } catch (Exception $e) { return false; }
}

// ============ 结构定义 ============

function mig_tables() {
    $opt = ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
    return [

        // 回收站：删除前把整行 JSON 存一份，可还原
        'recycle' =>
            'CREATE TABLE IF NOT EXISTS `recycle` (
                `id` INT AUTO_INCREMENT PRIMARY KEY,
                `src_table` VARCHAR(64) NOT NULL,
                `src_id` INT NOT NULL,
                `payload` TEXT NOT NULL,
                `summary` VARCHAR(200) DEFAULT \'\',
                `deleted_by` VARCHAR(50) DEFAULT \'\',
                `deleted_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX `idx_src` (`src_table`),
                INDEX `idx_time` (`deleted_at`)
            )' . $opt,

        // 管理员账号（多管理员 + 角色）
        'admins' =>
            'CREATE TABLE IF NOT EXISTS `admins` (
                `id` INT AUTO_INCREMENT PRIMARY KEY,
                `username` VARCHAR(50) NOT NULL UNIQUE,
                `password` VARCHAR(255) NOT NULL,
                `name` VARCHAR(50) DEFAULT \'\',
                `role` VARCHAR(20) DEFAULT \'mod\',
                `is_default` TINYINT DEFAULT 0,
                `last_login` DATETIME DEFAULT NULL,
                `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )' . $opt,

        // 老师账号（独立用户类别，与同学录完全分开）
        'teachers' =>
            'CREATE TABLE IF NOT EXISTS `teachers` (
                `id` INT AUTO_INCREMENT PRIMARY KEY,
                `name` VARCHAR(50) NOT NULL,
                `username` VARCHAR(50) DEFAULT \'\',
                `pwd` VARCHAR(255) DEFAULT \'\',
                `subject` VARCHAR(50) DEFAULT \'\' COMMENT \'任教学科\',
                `title` VARCHAR(50) DEFAULT \'\' COMMENT \'职称/身份\',
                `avatar` VARCHAR(20) DEFAULT \'\',
                `motto` VARCHAR(300) DEFAULT \'\',
                `quote` TEXT DEFAULT NULL,
                `status` TINYINT DEFAULT 1 COMMENT \'1=启用 0=停用\',
                `sort_order` INT DEFAULT 0,
                `last_login` DATETIME DEFAULT NULL,
                `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX `idx_teacher_status` (`status`)
            )' . $opt,

        // 学生/老师资料补充审批队列（内容超过阈值时先存这里，管理员通过后再生效）
        'profile_pending' =>
            'CREATE TABLE IF NOT EXISTS `profile_pending` (
                `id` INT AUTO_INCREMENT PRIMARY KEY,
                `user_type` VARCHAR(10) NOT NULL COMMENT \'student / teacher\',
                `user_id` INT NOT NULL,
                `user_name` VARCHAR(50) DEFAULT \'\',
                `data` TEXT,
                `chars` INT DEFAULT 0,
                `status` VARCHAR(10) DEFAULT \'pending\' COMMENT \'pending/approved/rejected\',
                `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                `reviewed_at` DATETIME DEFAULT NULL,
                `reviewed_by` VARCHAR(50) DEFAULT \'\',
                INDEX `idx_pp_status` (`status`),
                INDEX `idx_pp_user` (`user_type`,`user_id`)
            )' . $opt,

        // 操作日志
        'admin_log' =>
            'CREATE TABLE IF NOT EXISTS `admin_log` (
                `id` INT AUTO_INCREMENT PRIMARY KEY,
                `admin_name` VARCHAR(50) DEFAULT \'\',
                `admin_role` VARCHAR(20) DEFAULT \'\',
                `action` VARCHAR(64) NOT NULL,
                `target` VARCHAR(64) DEFAULT \'\',
                `detail` VARCHAR(500) DEFAULT \'\',
                `ip` VARCHAR(64) DEFAULT \'\',
                `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX `idx_time` (`created_at`),
                INDEX `idx_action` (`action`)
            )' . $opt,

        // 登录失败记录（防爆破）
        'login_try' =>
            'CREATE TABLE IF NOT EXISTS `login_try` (
                `id` INT AUTO_INCREMENT PRIMARY KEY,
                `ip` VARCHAR(64) NOT NULL,
                `ok` TINYINT DEFAULT 0,
                `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX `idx_ip_time` (`ip`, `created_at`)
            )' . $opt,

        // 禁言 / 封禁
        'mutes' =>
            'CREATE TABLE IF NOT EXISTS `mutes` (
                `id` INT AUTO_INCREMENT PRIMARY KEY,
                `name` VARCHAR(100) NOT NULL,
                `until_ts` INT DEFAULT 0,
                `reason` VARCHAR(200) DEFAULT \'\',
                `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX `idx_name` (`name`)
            )' . $opt,

        // 前台访问统计
        'visits' =>
            'CREATE TABLE IF NOT EXISTS `visits` (
                `id` INT AUTO_INCREMENT PRIMARY KEY,
                `day` DATE NOT NULL,
                `page` VARCHAR(64) DEFAULT \'\',
                `ip_hash` VARCHAR(64) DEFAULT \'\',
                `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX `idx_day` (`day`),
                INDEX `idx_page` (`page`)
            )' . $opt,

        // 站内通知
        'admin_notice' =>
            'CREATE TABLE IF NOT EXISTS `admin_notice` (
                `id` INT AUTO_INCREMENT PRIMARY KEY,
                `kind` VARCHAR(32) NOT NULL,
                `title` VARCHAR(200) NOT NULL,
                `is_read` TINYINT DEFAULT 0,
                `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX `idx_read` (`is_read`)
            )' . $opt,

        // 敏感词
        'badwords' =>
            'CREATE TABLE IF NOT EXISTS `badwords` (
                `id` INT AUTO_INCREMENT PRIMARY KEY,
                `word` VARCHAR(64) NOT NULL UNIQUE,
                `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )' . $opt,

        // 背景音乐（管理员上传，按时段自动切换）
        'music_bgm' =>
            'CREATE TABLE IF NOT EXISTS `music_bgm` (
                `id` INT AUTO_INCREMENT PRIMARY KEY,
                `title` VARCHAR(100) NOT NULL DEFAULT "" COMMENT "显示名称",
                `filename` VARCHAR(255) NOT NULL COMMENT "相对 memory/music/ 的路径",
                `start_hour` TINYINT DEFAULT 6 COMMENT "开始小时 0-23",
                `end_hour`   TINYINT DEFAULT 18 COMMENT "结束小时 0-23",
                `time_label` VARCHAR(20) DEFAULT "白天" COMMENT "白天/日落/晚上/自定义",
                `is_default` TINYINT DEFAULT 0 COMMENT "1=默认 无时段匹配时播这个",
                `sort_order` INT DEFAULT 0,
                `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX `idx_hour` (`start_hour`, `end_hour`)
            )' . $opt,

        // 在线心跳（15 秒刷新一次，看最后 heartbeat 时间即可知是否在线）
        'classmate_online' =>
            'CREATE TABLE IF NOT EXISTS `classmate_online` (
                `name` VARCHAR(50) NOT NULL PRIMARY KEY,
                `heartbeat` INT DEFAULT 0,
                `last_page` VARCHAR(50) DEFAULT "",
                `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )' . $opt,

        // 聊天已读回执
        'chat_reads' =>
            'CREATE TABLE IF NOT EXISTS `chat_reads` (
                `reader` VARCHAR(50) NOT NULL,
                `message_id` INT NOT NULL,
                `read_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (`reader`, `message_id`)
            )' . $opt,

        // 签到墙
        'checkins' =>
            'CREATE TABLE IF NOT EXISTS `checkins` (
                `id` INT AUTO_INCREMENT PRIMARY KEY,
                `name` VARCHAR(50) NOT NULL,
                `year` INT NOT NULL,
                `date` DATE NOT NULL,
                `mood` VARCHAR(20) DEFAULT "",
                `message` VARCHAR(300) DEFAULT "",
                `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX `idx_name` (`name`),
                INDEX `idx_date` (`date`)
            )' . $opt,

        // 班级投票
        'polls' =>
            'CREATE TABLE IF NOT EXISTS `polls` (
                `id` INT AUTO_INCREMENT PRIMARY KEY,
                `question` VARCHAR(200) NOT NULL,
                `author` VARCHAR(50) DEFAULT "",
                `multiple` TINYINT DEFAULT 0,
                `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX `idx_time` (`created_at`)
            )' . $opt,

        'poll_options' =>
            'CREATE TABLE IF NOT EXISTS `poll_options` (
                `id` INT AUTO_INCREMENT PRIMARY KEY,
                `poll_id` INT NOT NULL,
                `text` VARCHAR(120) NOT NULL,
                `votes` INT DEFAULT 0,
                INDEX `idx_poll` (`poll_id`)
            )' . $opt,

        // 一人一票（同一 poll 同一 voter 只能记一次）
        'poll_votes' =>
            'CREATE TABLE IF NOT EXISTS `poll_votes` (
                `id` INT AUTO_INCREMENT PRIMARY KEY,
                `poll_id` INT NOT NULL,
                `option_id` INT NOT NULL,
                `voter` VARCHAR(50) NOT NULL,
                `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                UNIQUE KEY `uniq_vote` (`poll_id`, `voter`),
                INDEX `idx_option` (`option_id`)
            )' . $opt,

        // 照片点赞（一台设备一张照片只记一次）
        'photo_likes' =>
            'CREATE TABLE IF NOT EXISTS `photo_likes` (
                `id` INT AUTO_INCREMENT PRIMARY KEY,
                `photo_id` INT NOT NULL,
                `who` VARCHAR(80) NOT NULL,
                `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                UNIQUE KEY `uniq_like` (`photo_id`, `who`),
                INDEX `idx_photo` (`photo_id`)
            )' . $opt,

        // 照片底下的一句话
        'photo_comments' =>
            'CREATE TABLE IF NOT EXISTS `photo_comments` (
                `id` INT AUTO_INCREMENT PRIMARY KEY,
                `photo_id` INT NOT NULL,
                `name` VARCHAR(50) DEFAULT "",
                `content` VARCHAR(300) NOT NULL,
                `approved` TINYINT DEFAULT 1,
                `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX `idx_photo` (`photo_id`)
            )' . $opt,
    ];
}

function mig_columns() {
    return [
        ['guestbook', 'approved', "ALTER TABLE `guestbook` ADD `approved` TINYINT DEFAULT 1 COMMENT '1=通过 0=待审'"],
        ['guestbook', 'ip_hash',  "ALTER TABLE `guestbook` ADD `ip_hash` VARCHAR(64) DEFAULT ''"],
        ['classmates', 'status',  "ALTER TABLE `classmates` ADD `status` TINYINT DEFAULT 1 COMMENT '1=启用 0=停用'"],
        ['classmates', 'username',"ALTER TABLE `classmates` ADD `username` VARCHAR(50) DEFAULT '' COMMENT '登录账号'"],
        ['classmates', 'sort_order', "ALTER TABLE `classmates` ADD `sort_order` INT DEFAULT 0"],
        ['photos', 'thumb',       "ALTER TABLE `photos` ADD `thumb` VARCHAR(500) DEFAULT ''"],
        ['capsules', 'unlock_at', "ALTER TABLE `capsules` ADD `unlock_at` DATETIME DEFAULT NULL COMMENT '解封时间'"],
        ['chat_messages', 'to_name', "ALTER TABLE `chat_messages` ADD `to_name` VARCHAR(50) DEFAULT '' COMMENT '私聊目标用户名，空=公屏'"],
        ['chat_messages', 'is_dm',   "ALTER TABLE `chat_messages` ADD `is_dm` TINYINT DEFAULT 0 COMMENT '1=私聊 0=公屏'"],
        ['chat_messages', 'mentioned_names', "ALTER TABLE `chat_messages` ADD `mentioned_names` TEXT DEFAULT NULL COMMENT '被@的人名列表，JSON数组'"],
        ['chat_messages', 'recalled', "ALTER TABLE `chat_messages` ADD `recalled` TINYINT DEFAULT 0 COMMENT '1=撤回'"],
        ['chat_messages', 'recalled_at', "ALTER TABLE `chat_messages` ADD `recalled_at` DATETIME DEFAULT NULL"],
        ['guestbook', 'parent_id', "ALTER TABLE `guestbook` ADD `parent_id` INT DEFAULT 0 COMMENT '嵌套回复的父ID'"],
        ['guestbook', 'reply_to', "ALTER TABLE `guestbook` ADD `reply_to` VARCHAR(50) DEFAULT '' COMMENT '回复谁的名字'"],
        ['capsules', 'parent_id', "ALTER TABLE `capsules` ADD `parent_id` INT DEFAULT 0 COMMENT '嵌套回复'"],
        ['photos', 'uploader', "ALTER TABLE `photos` ADD `uploader` VARCHAR(50) DEFAULT '' COMMENT '上传者昵称'"],
        ['photos', 'approved', "ALTER TABLE `photos` ADD `approved` TINYINT DEFAULT 1 COMMENT '1=显示 0=待审'"],
        ['gzh_images', 'remote', "ALTER TABLE `gzh_images` ADD `remote` VARCHAR(500) DEFAULT NULL COMMENT 'GitHub 外链，非空时优先读外链'"],
    ];
}

function mig_indexes() {
    return [
        ['classmates', 'idx_username', "ALTER TABLE `classmates` ADD INDEX `idx_username` (`username`)"],
        ['classmates', 'idx_status',   "ALTER TABLE `classmates` ADD INDEX `idx_status` (`status`)"],
        ['guestbook',  'idx_approved', "ALTER TABLE `guestbook` ADD INDEX `idx_approved` (`approved`)"],
        ['chat_messages', 'idx_name',  "ALTER TABLE `chat_messages` ADD INDEX `idx_name` (`name`)"],
    ];
}

function mig_has_index($pdo, $t, $idx) {
    try {
        $st = $pdo->prepare(
            'SELECT COUNT(*) FROM information_schema.statistics
             WHERE table_schema = DATABASE() AND table_name = ? AND index_name = ?'
        );
        $st->execute([$t, $idx]);
        return (int)$st->fetchColumn() > 0;
    } catch (Exception $e) { return false; }
}

// ============ 种子数据 ============

function mig_seed(&$log) {
    $pdo = getDB();

    // 1) 默认超管账号：密码沿用 settings.admin_pwd，没有就用 123456
    try {
        $n = (int)$pdo->query('SELECT COUNT(*) FROM `admins`')->fetchColumn();
        if ($n === 0) {
            $pwd  = setting('admin_pwd', '');
            if ($pwd === '') $pwd = '123456';
            // settings 里可能已经是 hash，这里统一重新 hash 明文
            $hash = password_hash($pwd, PASSWORD_DEFAULT);
            $st = $pdo->prepare('INSERT INTO `admins` (username, password, name, role, is_default) VALUES (?,?,?,?,1)');
            $st->execute(['admin', $hash, '超级管理员', 'super']);
            $log[] = '初始化默认超管账号 admin';
        }
    } catch (Exception $e) { $log[] = '!! 初始化超管失败: ' . $e->getMessage(); }

    // 2) 默认敏感词
    try {
        $n = (int)$pdo->query('SELECT COUNT(*) FROM `badwords`')->fetchColumn();
        if ($n === 0) {
            $words = ['广告', '加微信', '代刷', '博彩', '赌博', '色情', '私聊我', '出售'];
            $st = $pdo->prepare('INSERT IGNORE INTO `badwords` (`word`) VALUES (?)');
            foreach ($words as $w) $st->execute([$w]);
            $log[] = '内置 ' . count($words) . ' 个默认敏感词';
        }
    } catch (Exception $e) { $log[] = '!! 初始化敏感词失败: ' . $e->getMessage(); }

    // 3) 给没 status 的老同学补默认启用
    try {
        $pdo->exec('UPDATE `classmates` SET `status` = 1 WHERE `status` IS NULL');
    } catch (Exception $e) {}

    // 4) 老留言默认视为已通过
    try {
        $pdo->exec('UPDATE `guestbook` SET `approved` = 1 WHERE `approved` IS NULL');
    } catch (Exception $e) {}

    // 5) 给没有 username 的同学补一个（用 name 转拼音不可行，直接用 id 拼）
    try {
        $rows = $pdo->query("SELECT id, name FROM `classmates` WHERE `username` = '' OR `username` IS NULL")->fetchAll();
        if ($rows) {
            $st = $pdo->prepare('UPDATE `classmates` SET `username` = ? WHERE `id` = ?');
            foreach ($rows as $r) $st->execute(['u' . $r['id'], $r['id']]);
            $log[] = '为 ' . count($rows) . ' 位同学补了登录账号';
        }
    } catch (Exception $e) {}
}

// ============ 主入口 ============

function run_migration($force = false) {
    $log = [];
    try {
        $pdo = getDB();
    } catch (Exception $e) {
        return ['!! 数据库连不上: ' . $e->getMessage()];
    }

    if (!$force && setting('schema_ver', '0') === SCHEMA_VER) {
        return []; // 已是最新，零开销直接返回
    }

    foreach (mig_tables() as $name => $ddl) {
        try {
            if (!mig_has_table($pdo, $name)) {
                $pdo->exec($ddl);
                $log[] = "建表 $name";
            }
        } catch (Exception $e) {
            $log[] = "!! 建表 $name 失败: " . $e->getMessage();
        }
    }

    foreach (mig_columns() as $c) {
        list($t, $col, $sql) = $c;
        try {
            if (mig_has_table($pdo, $t) && !mig_has_column($pdo, $t, $col)) {
                $pdo->exec($sql);
                $log[] = "加列 $t.$col";
            }
        } catch (Exception $e) {
            $log[] = "!! 加列 $t.$col 失败: " . $e->getMessage();
        }
    }

    foreach (mig_indexes() as $ix) {
        list($t, $idx, $sql) = $ix;
        try {
            if (mig_has_table($pdo, $t) && !mig_has_index($pdo, $t, $idx)) {
                $pdo->exec($sql);
                $log[] = "建索引 $t.$idx";
            }
        } catch (Exception $e) {
            // 索引重名/字段已有索引都会报错，忽略即可
        }
    }

    mig_seed($log);

    // 记录版本，下次直接跳过
    try {
        $st = $pdo->prepare('INSERT INTO `settings` (`key`, `value`) VALUES (?, ?)
                             ON DUPLICATE KEY UPDATE `value` = VALUES(`value`)');
        $st->execute(['schema_ver', SCHEMA_VER]);
        $log[] = '结构版本 → ' . SCHEMA_VER;
    } catch (Exception $e) {
        $log[] = '!! 写版本号失败: ' . $e->getMessage();
    }

    return $log;
}

// 直接访问 migrate.php 时输出报告
if (basename($_SERVER['SCRIPT_FILENAME'] ?? '') === 'migrate.php') {
    header('Content-Type: text/html; charset=utf-8');
    echo '<meta charset="utf-8"><style>body{font-family:Consolas,monospace;background:#0f172a;color:#e2e8f0;padding:24px;line-height:1.9}'
       . 'h2{color:#a5b4fc}b{color:#34d399}</style>';
    echo '<h2>数据库自迁移报告</h2>';
    echo '当前结构版本：<b>' . SCHEMA_VER . '</b><br>';
    echo '数据库记录版本：' . htmlspecialchars(setting('schema_ver', '(未设置)')) . '<br><hr>';
    $l = run_migration(true);
    if (!$l) {
        echo '无需改动，结构已是最新。<br>';
    } else {
        foreach ($l as $line) echo htmlspecialchars($line) . '<br>';
    }
    echo '<hr>完成。可关闭本页。';
    exit;
}
