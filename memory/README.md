# 部署到云虚拟主机

## 文件清单（upload/ 目录里的东西）
```
index.php          访客端
admin.php          管理后台
api.php            接口
config.php         数据库配置（install.php 会自动生成）
config_template.php 配置模板（安装后删）
install.php        一键安装向导
.htaccess          Apache 保护
```

## 部署步骤

### 1. 上传文件
把 upload/ 目录里**所有文件**传到你虚拟主机的网站根目录（一般是 `wwwroot/` 或 `public_html/`）。

### 2. 建数据库
在虚拟主机控制面板里建一个 MySQL 数据库，记下：
- 数据库地址（一般是 localhost 或 127.0.0.1）
- 数据库名
- 数据库用户名
- 数据库密码

### 3. 运行安装向导
浏览器打开：`http://你的域名/install.php`

填上数据库信息，设置访客密码和管理员密码，点"开始安装"。

### 4. 删除安装文件
安装完成后，**必须删除**：
- `install.php`
- `config_template.php`

不删会有安全风险。

### 5. 访问
- 前台：`http://你的域名/index.php`（访客密码就是你设的那个）
- 后台：`http://你的域名/admin.php`（管理员密码就是你设的那个）

## 企业级加固内容
- 密码用 password_hash 存储，不裸奔
- 所有输入用 strip_tags 过滤，防 XSS
- 数据库字段白名单，防 SQL 注入
- PDO 预处理，关闭模拟预处理
- session cookie 加 httponly 和 samesite
- 登录成功后 regenerate session id，防 session 固定
- 生产环境关闭错误显示，出错只返回 JSON
- .htaccess 保护 config.php 不被直接访问
- 关闭目录列表

## 注意
- 虚拟主机必须支持 PHP 7.0+ 和 MySQL
- 如果你的虚拟主机是 Nginx，.htaccess 不生效，需要在面板里自己配置
- 装完记得删 install.php
