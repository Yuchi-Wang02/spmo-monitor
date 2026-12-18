"""
build_demo.py —— 把正在运行的本地服务导出成一份静态演示，放进 docs/，供 GitHub Pages 展示。

用法（先启动 server.py，等第一次加载完成）：
    .venv/bin/python tools/build_demo.py            # 默认读 http://127.0.0.1:8765
    .venv/bin/python tools/build_demo.py http://host:port

导出内容：
    docs/index.html            页面（资源改成相对路径，并打开演示模式）
    docs/style.css, app.js     与 static/ 相同
    docs/data/snapshot.json    当前快照
    docs/data/stocks.json      所有可点击股票的详情打包成一个文件（持仓 + AI 链风向标）
"""
import json
import os
import re
import shutil
import sys
import time
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STATIC = os.path.join(ROOT, "static")
DOCS = os.path.join(ROOT, "docs")
BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8765").rstrip("/")


def get_json(path, tries=3):
    for i in range(tries):
        try:
            with urllib.request.urlopen(BASE + path, timeout=60) as r:
                return json.load(r)
        except Exception as exc:
            if i == tries - 1:
                raise
            print(f"  重试 {path}：{exc}")
            time.sleep(3)


def write_json(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))


def main():
    print(f"读取快照：{BASE}/api/snapshot")
    snap = get_json("/api/snapshot")
    snap.pop("stale_error", None)

    tickers = [h["t"] for h in snap.get("holdings", []) if h.get("px") is not None]
    for x in (snap.get("rotation") or {}).get("ai", {}).get("names", []):
        if x["t"] not in tickers:
            tickers.append(x["t"])

    data_dir = os.path.join(DOCS, "data")
    shutil.rmtree(data_dir, ignore_errors=True)
    write_json(os.path.join(data_dir, "snapshot.json"), snap)

    stocks = {}
    for i, t in enumerate(tickers, 1):
        try:
            stocks[t] = get_json("/api/stock/" + t)
        except Exception as exc:
            print(f"  跳过 {t}：{exc}")
            continue
        if i % 20 == 0 or i == len(tickers):
            print(f"  个股详情 {i}/{len(tickers)}")

    write_json(os.path.join(data_dir, "stocks.json"), stocks)
    ok = len(stocks)

    # 页面：/static/xxx 改成相对路径；在脚本之前打开演示模式，演示默认英文（?lang=zh 可切中文）
    with open(os.path.join(STATIC, "index.html"), encoding="utf-8") as f:
        html = f.read()
    html = html.replace('href="/static/', 'href="').replace('src="/static/', 'src="')
    html = html.replace('<script src="i18n.js"></script>',
                        "<script>window.SPMO_DEMO=true;window.SPMO_LANG='en';</script>\n<script src=\"i18n.js\"></script>")
    assert "SPMO_DEMO" in html, "index.html 里没找到 i18n.js 的 script 标签"
    html = re.sub(r"<title>(.*?)</title>", r"<title>\1 · 在线演示</title>", html, count=1)
    with open(os.path.join(DOCS, "index.html"), "w", encoding="utf-8") as f:
        f.write(html)
    for name in ("style.css", "app.js", "i18n.js"):
        shutil.copyfile(os.path.join(STATIC, name), os.path.join(DOCS, name))
    with open(os.path.join(DOCS, ".nojekyll"), "w") as f:
        f.write("# Tells GitHub Pages to serve docs/ as-is, without Jekyll.\n")

    meta = snap.get("meta", {})
    print(f"完成：交易日 {meta.get('session_date')}，{len(snap.get('holdings', []))} 只持仓，"
          f"{ok} 份个股详情 → {DOCS}")


if __name__ == "__main__":
    main()
