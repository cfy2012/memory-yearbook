"""把预置网址写进 app/build.gradle.kts 的 DEFAULT_URL。
用法：python3 scripts/set_url.py "https://xxx.com/memory/index.php"
留空则清空（App 首次打开让用户手填）。
"""
import pathlib
import re
import sys

url = (sys.argv[1] if len(sys.argv) > 1 else "").strip()
target = pathlib.Path(__file__).resolve().parent.parent / "app" / "build.gradle.kts"
src = target.read_text(encoding="utf-8")

line = 'buildConfigField("String", "DEFAULT_URL", "\\"%s\\"")' % url
pattern = re.compile(r'buildConfigField\("String",\s*"DEFAULT_URL",\s*".*?"\)')
if pattern.search(src):
    out = pattern.sub(line, src, count=1)
else:
    out = src.replace('versionName = "1.0.0"', 'versionName = "1.0.0"\n        ' + line, 1)

target.write_text(out, encoding="utf-8")
print("DEFAULT_URL ->", url if url else "(空，首次打开手填)")
