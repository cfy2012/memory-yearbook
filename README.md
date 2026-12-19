# 我们的四年 · 班级纪念册

**下载手机版**：[memory-yearbook-1.0.1.apk](https://github.com/cfy2012/memory-yearbook/releases/download/v1.0.1/memory-yearbook-1.0.1.apk) · [所有版本](https://github.com/cfy2012/memory-yearbook/releases)

---

## 里面有什么

| 目录 | 是什么 |
| --- | --- |
| `memory/` | 网站本体（PHP + MySQL），丢到服务器的 `memory/` 目录即可 |
| `android/` | 手机壳，见 `android/README.md` |
| `.github/workflows/android.yml` | 云端编译 apk 的任务，推 `android/` 相关改动会自动跑 |

## 手机怎么装

1. 手机浏览器打开上面那个 apk 链接，下载。
2. 允许「安装未知来源应用」，装完桌面出现「纪念册」。
3. 打开就直接进站（网址已经内置 `http://ser270472228666.ahostxg.idc001.site/memory/`）；想换网址点右上角 `⋮` →「改网址」。

也可以不装 apk：手机 Chrome 打开网站 →「添加到主屏幕」，效果差不多。

## 部署网站

把 `memory/` 覆盖到服务器，**先放回你自己的 `config.php`**（数据库账号密码在里面，这个仓库里没有），然后浏览器打开 `你的域名/memory/migrate.php` 跑一次迁移。

## 改 apk 里的默认网址

改 `android/app/build.gradle.kts`：

```kotlin
buildConfigField("String", "DEFAULT_URL", "\"https://你的域名/memory/index.php\"")
```

留空就是首次打开手填。

---

⚠️ 这个仓库里**没有** `config.php`。别把它提交上来。