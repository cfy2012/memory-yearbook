# 我们的四年 · 班级纪念册

- `memory/` 是网站本体（PHP + MySQL），丢到服务器的 `memory/` 目录即可，**部署前先放回你自己的 `config.php`**。
- `android/` 是手机壳，`android/README.md` 里写了怎么用 GitHub Actions 出 apk。
- `.github/workflows/android.yml` 就是那个云端编译任务，push 到 main 会自动跑。

⚠️ 这个仓库里**没有** `config.php`（数据库账号密码在里面），部署时用你自己的那份。别把它提交上来。