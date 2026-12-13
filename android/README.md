# 纪念册 App 外壳（Android）

把网页装进手机。三条路，按省事程度排：

1. **PWA 直接装**（0 成本）：手机浏览器打开站点 →「添加到主屏幕」。图标、全屏、无地址栏，够用。
2. **这个壳 + GitHub Actions**（要个仓库）：push 代码，云端跑 Gradle，产出 apk 下载。
3. 本地装 Android Studio 打开 `android/` 自己跑 —— 只有你要改壳的时候才需要。

---

## 一、用 GitHub Actions 出 apk

### 1. 先建仓库

把整个项目（网站 + `android/` + `.github/`）推上去就行。**记得 `.gitignore` 已经排除了 `memory/config.php`** —— 数据库密码不能进仓库。

```bash
git init
git add .
git commit -m "yearbook: web + android shell"
git branch -M main
git remote add origin https://github.com/你的名字/你的仓库.git
git push -u origin main
```

### 2. 它会自己跑

`.github/workflows/android.yml` 在两种情况下触发：

- 往 `main` 推代码（只改 `android/` 相关文件时）
- 手动：仓库 → Actions → Build APK → Run workflow

跑完在 **Actions → 那次运行 → Artifacts** 里下 `memory-yearbook-apk`，解开就是 `app-debug.apk`，传到手机点安装（要允许「安装未知来源应用」）。

### 3. 想预置网址（可选）

默认 apk 第一次打开会让你手填网址。想直接进站，两种改法：

- 改 `android/app/build.gradle.kts` 里的
  ```kotlin
  buildConfigField("String", "DEFAULT_URL", "\"https://你的域名/memory/index.php\"")
  ```
- 或者手动跑 workflow 时，在 `url` 输入框里填地址，CI 会自己改。

### 4. 想要正式签名的包

CI 现在出的是 debug 包，能装能分发给同学，但不是应用商店那种。要签：

```bash
keytool -genkey -v -keystore yearbook.jks -keyalg RSA -keysize 2048 -validity 10000 -alias yearbook
```

然后把 `yearbook.jks` 转 base64 放进仓库 Secrets（`KEYSTORE_BASE64`、`KEY_ALIAS`、`KEY_PASSWORD`、`STORE_PASSWORD`），在 `app/build.gradle.kts` 里加 `signingConfigs`。这一步不做也能用。

---

## 二、壳里做了什么

- 全屏 WebView，开了 JS / DOM Storage / Cookie，站点的登录态能用
- **照片上传**能选相册（`onShowFileChooser`）
- **下载**（纪念卡 PNG）交给系统
- 站外链接用系统浏览器打开，不会把用户困在壳里
- 下拉刷新
- 返回键：能后退就后退，退到底再按一次才退出
- 右上角 `⋮`：刷新 / 改网址 / 用浏览器打开 / 关于
- 断网或打不开时有错误页，带重试和改网址
- 状态栏、导航栏都压成站点的深色

## 三、改壳要注意

- `namespace` 和 `applicationId` 都是 `com.memory.yearbook`，改包名要一起改。
- `minSdk 24`（Android 7.0），`targetSdk 35`。
- 图标在 `app/src/main/res/mipmap-*/ic_launcher.png`，换成自己的图直接覆盖，尺寸按目录名来。

## 四、一句实话

这套 Kotlin 代码是照着标准 WebView 容器写的，**没在这台机器上编译过**（本机没装 Android SDK）。第一次在 Actions 上跑，如果报错，把日志里 `e: ` 开头那几行发出来，基本都是一行就能修的语法/依赖问题。
