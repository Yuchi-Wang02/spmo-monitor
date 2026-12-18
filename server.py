"""
server.py —— 本地服务：后台线程定时刷新行情，前台提供页面和 /api/snapshot。

运行：  .venv/bin/python server.py      （或直接双击 start.command）
浏览：  http://127.0.0.1:8765
停止：  按 Ctrl+C
"""
import json
import os
import re
import warnings
import sys
import threading
import time
import traceback
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import data
import analysis
import stock

# 要放在 import data（它会导入 yfinance）之后才生效：yfinance 导入时会把自己的弃用提示打开。
# 这些提示只是 pandas 的版本兼容信息，不影响结果，关掉让终端清爽。
warnings.filterwarnings("ignore", category=DeprecationWarning)

PORT = int(os.environ.get("SPMO_PORT", "8765"))
HOST = os.environ.get("SPMO_HOST", "127.0.0.1")   # 本机用 127.0.0.1；放到服务器上时设环境变量 SPMO_HOST=0.0.0.0
QUOTE_INTERVAL = 60      # 秒：ETF、SPY 与成分股报价的刷新间隔
DAILY_INTERVAL = 1800    # 秒：日线历史、板块权重、基金规模、财报日历的刷新间隔
NEWS_INTERVAL = 600      # 秒：热点新闻的刷新间隔

HERE = os.path.dirname(os.path.abspath(__file__))
INDEX_FILE = os.path.join(HERE, "static", "index.html")

state = {
    "snapshot": None,      # 最新一帧，页面每次请求都拿它
    "error": None,         # 最近一次失败原因
    "alerts": [],          # 事件流
    "daily": None, "spy_sectors": {}, "fund_info": {}, "last_daily": 0.0,
    "holdings": [], "meta": {}, "sectors": {},
    "market": {}, "news": [], "earnings": {}, "last_news": 0.0,
    "styles": None,        # 风格 / 板块 ETF 与 AI 链风向标的一年日线
    "intra": None,         # 最近一次下载的分钟线（个股详情的日内图复用它）
}
lock = threading.Lock()


def log(msg):
    print(datetime.now().strftime("%H:%M:%S"), msg, flush=True)


def refresh_daily():
    """每半小时：重新读持仓文件、补板块归属、拉一年日线、SPY 板块权重、基金规模"""
    holdings, meta = data.load_holdings()
    tickers = [h["t"] for h in holdings]
    sectors = data.get_sectors(tickers, log)
    log(f"拉取 {len(tickers) + 2} 只代码的日线……")
    daily = data.fetch_daily(["SPMO", "SPY"] + tickers)
    log(f"拉取 {len(analysis.STYLE_TICKERS)} 只风格 / 板块 ETF 的日线……")
    styles = data.fetch_daily(analysis.STYLE_TICKERS)
    earnings = analysis.fetch_earnings(tickers, log)
    with lock:
        state.update(holdings=holdings, meta=meta, sectors=sectors, daily=daily, styles=styles,
                     spy_sectors=data.fetch_spy_sectors(), fund_info=data.fetch_fund_info(),
                     earnings=earnings, last_daily=time.time())


def refresh_quotes():
    """每分钟：拉分钟线，重算快照，更新事件流"""
    tickers = [h["t"] for h in state["holdings"]]
    intra = data.fetch_intraday(["SPMO", "SPY"] + tickers)
    market = analysis.fetch_market()
    if time.time() - state["last_news"] > NEWS_INTERVAL:
        state["news"] = analysis.fetch_news(state["holdings"], state["snapshot"], log)
        state["last_news"] = time.time()
    snap = data.build_snapshot(state["holdings"], state["meta"], state["sectors"], intra,
                               state["daily"], state["spy_sectors"], state["fund_info"])
    analysis.enrich(snap, state["daily"], market, state["news"], state["earnings"], state["styles"])
    with lock:
        data.update_alerts(state["alerts"], snap, state["snapshot"])
        snap["alerts"] = list(state["alerts"])
        state["snapshot"], state["error"] = snap, None
        state["intra"], state["market"] = intra, market
    e = snap["etf"]
    log(f"刷新完成  SPMO {e['last']}（{e['chg']:+.2f}%）  持仓 {snap['meta']['n_holdings']} 只  "
        f"报价时间 {snap['meta']['quote_time']} ET")


def refresh_loop():
    backoff = QUOTE_INTERVAL
    while True:
        try:
            if time.time() - state["last_daily"] > DAILY_INTERVAL:
                refresh_daily()
            refresh_quotes()
            backoff = QUOTE_INTERVAL
        except Exception as exc:                       # 网络或限流出错：记下原因，退避后重试
            with lock:
                state["error"] = str(exc)
            log(f"刷新失败：{exc}")
            traceback.print_exc()
            backoff = min(backoff * 2, 600)
        time.sleep(backoff)


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        path = self.path.split("?")[0]
        if path in ("/", "/index.html"):
            with open(INDEX_FILE, "rb") as f:
                self._send(200, "text/html; charset=utf-8", f.read())
        elif path == "/api/snapshot":
            with lock:
                snap, err = state["snapshot"], state["error"]
            if snap is None:
                body = json.dumps({"error": err or "数据加载中，请稍候"}, ensure_ascii=False)
                self._send(503, "application/json; charset=utf-8", body.encode("utf-8"))
            else:
                if err:
                    snap = dict(snap, stale_error=err)
                self._send(200, "application/json; charset=utf-8",
                           json.dumps(snap, ensure_ascii=False).encode("utf-8"))
        elif path.startswith("/api/stock/"):
            t = path.rsplit("/", 1)[-1].upper()
            if not re.fullmatch(r"[A-Z][A-Z0-9.\-]{0,7}", t):
                self._send(400, "application/json; charset=utf-8", b'{"error":"bad ticker"}')
                return
            with lock:
                args = (state["snapshot"], state["daily"], state["styles"], state["intra"], state["market"], state["earnings"])
            try:
                detail = stock.stock_detail(t, *args)
            except Exception as exc:
                log(f"个股详情失败（{t}）：{exc}")
                detail = None
            if detail is None:
                body = json.dumps({"error": f"没有 {t} 的数据"}, ensure_ascii=False)
                self._send(404, "application/json; charset=utf-8", body.encode("utf-8"))
            else:
                self._send(200, "application/json; charset=utf-8",
                           json.dumps(detail, ensure_ascii=False).encode("utf-8"))
        elif path.startswith("/static/"):
            name = os.path.basename(path)
            ctype = {"css": "text/css; charset=utf-8",
                     "js": "application/javascript; charset=utf-8"}.get(name.rsplit(".", 1)[-1])
            full = os.path.join(HERE, "static", name)
            if ctype and os.path.isfile(full):
                with open(full, "rb") as f:
                    self._send(200, ctype, f.read())
            else:
                self._send(404, "text/plain; charset=utf-8", b"not found")
        else:
            self._send(404, "text/plain; charset=utf-8", b"not found")

    def _send(self, code, ctype, body):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, fmt, *args):     # 不打印每一次 HTTP 请求，保持终端清爽
        pass


def main():
    threading.Thread(target=refresh_loop, daemon=True).start()
    httpd = ThreadingHTTPServer((HOST, PORT), Handler)
    log(f"SPMO 监控台已启动：http://{HOST}:{PORT}   （第一次加载约需 1 分钟，Ctrl+C 停止）")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        log("已停止")
        sys.exit(0)


if __name__ == "__main__":
    main()
