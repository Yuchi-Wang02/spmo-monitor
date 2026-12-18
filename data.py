"""
data.py —— 从 Yahoo Finance（yfinance）拉取行情，并计算页面需要的全部指标。

对外只用到三类函数：
  load_holdings()          读取 holdings.csv（持仓名单与权重）
  fetch_*() / get_sectors  取数据：分钟线、日线、SPY 板块权重、基金规模、每只股票的板块归属
  build_snapshot(...)      把数据算成页面要的 dict（可以直接 json.dumps）
  update_alerts(...)       和上一帧比较，生成事件流

所有价格类指标都用"相对昨收的涨跌幅"表示，和页面里的定义一致。
"""
import csv
import json
import math
import os
from datetime import datetime, time as dtime
from zoneinfo import ZoneInfo

import numpy as np
import pandas as pd
import yfinance as yf

ET = ZoneInfo("America/New_York")
HERE = os.path.dirname(os.path.abspath(__file__))
HOLDINGS_FILE = os.path.join(HERE, "holdings.csv")
SECTOR_CACHE = os.path.join(HERE, "sectors_cache.json")

# Yahoo 的板块名 → 页面里用的板块代码
SECTOR_CODE = {
    "Technology": "IT", "Financial Services": "FIN", "Industrials": "IND",
    "Consumer Cyclical": "CD", "Communication Services": "COM", "Healthcare": "HC",
    "Consumer Defensive": "CS", "Utilities": "UT", "Energy": "EN",
    "Basic Materials": "MAT", "Real Estate": "RE",
}
# SPY 板块权重接口里的键名 → 同一套代码
SPY_KEY_CODE = {
    "technology": "IT", "financial_services": "FIN", "industrials": "IND",
    "consumer_cyclical": "CD", "communication_services": "COM", "healthcare": "HC",
    "consumer_defensive": "CS", "utilities": "UT", "energy": "EN",
    "basic_materials": "MAT", "realestate": "RE",
}


# ---------- 持仓名单 ----------
def _find_col(header, keywords):
    """在表头里找包含关键词的列号，找不到返回 None"""
    for i, h in enumerate(header):
        for k in keywords:
            if k in h:
                return i
    return None


def load_holdings():
    """读 holdings.csv。

    兼容两种表头：本项目的 ticker,name,weight，以及 Invesco 官网导出的
    Holding Ticker / Name / Weight。以 # 开头的行是备注（例如 #as_of）。
    返回 (持仓列表, 备注字典)。
    """
    rows, meta = [], {}
    with open(HOLDINGS_FILE, newline="", encoding="utf-8-sig") as f:
        header = None
        ti = ni = wi = None
        for raw in csv.reader(f):
            if not raw or not raw[0].strip():
                continue
            if raw[0].startswith("#"):
                meta[raw[0].lstrip("#").strip()] = raw[1].strip() if len(raw) > 1 else ""
                if len(raw) > 2:
                    meta["source"] = raw[2].strip()
                continue
            if header is None:
                header = [h.strip().lower() for h in raw]
                ti = _find_col(header, ("ticker", "symbol"))
                ni = _find_col(header, ("name", "company", "security"))
                wi = _find_col(header, ("weight", "% tna", "tna"))     # Invesco 的权重列叫 "% TNA"
                ci = _find_col(header, ("class",))                      # Invesco 有 "Class of shares" 列
                if ti is None or wi is None:
                    raise ValueError("holdings.csv 需要包含 ticker/symbol 和 weight（或 % TNA）两列")
                continue
            try:
                t = raw[ti].strip().upper().replace(".", "-")   # Yahoo 用 BRK-B 而不是 BRK.B
                w = float(raw[wi].replace("%", "").replace(",", "").strip())
            except (IndexError, ValueError):
                continue
            if not t or t in ("CASH", "USD", "-", "--", "N/A") or w <= 0:
                continue
            if ci is not None and ci < len(raw):                 # 跳过货币基金、现金、借券等非股票行
                cls = raw[ci].lower()
                if any(k in cls for k in ("money market", "currency", "cash", "lending")):
                    continue
            name = raw[ni].strip() if ni is not None and ni < len(raw) and raw[ni].strip() else t
            rows.append({"t": t, "n": name, "w": w})
    return rows, meta


# ---------- 取数据 ----------
def fetch_intraday(tickers):
    """最近一个交易日的 1 分钟 K 线（多代码一次下载）"""
    return yf.download(tickers, period="1d", interval="1m", group_by="ticker",
                       auto_adjust=False, progress=False, threads=True)


def fetch_daily(tickers):
    """最近一年的日线"""
    return yf.download(tickers, period="1y", interval="1d", group_by="ticker",
                       auto_adjust=False, progress=False, threads=True)


def fetch_spy_sectors():
    """S&P 500（用 SPY 代表）的板块权重，百分比"""
    try:
        sw = yf.Ticker("SPY").funds_data.sector_weightings or {}
        return {SPY_KEY_CODE.get(k, "OTH"): round(float(v) * 100, 2) for k, v in sw.items()}
    except Exception:
        return {}


def fetch_fund_info():
    """ETF 规模与费率（info 接口慢，半小时取一次足够）"""
    try:
        info = yf.Ticker("SPMO").info
        return {"aum": info.get("totalAssets"),
                "expense": info.get("netExpenseRatio") or info.get("annualReportExpenseRatio")}
    except Exception:
        return {"aum": None, "expense": None}


def get_sectors(tickers, log=print):
    """每只股票的板块归属。第一次要逐只查询（约 0.5 秒一只），结果存到 sectors_cache.json，之后直接读缓存。"""
    cache = {}
    if os.path.exists(SECTOR_CACHE):
        with open(SECTOR_CACHE, encoding="utf-8") as f:
            cache = json.load(f)
    missing = [t for t in tickers if t not in cache]
    for i, t in enumerate(missing):
        try:
            sector = yf.Ticker(t).info.get("sector")
        except Exception:
            sector = None
        cache[t] = SECTOR_CODE.get(sector, "OTH")
        if (i + 1) % 10 == 0 or i + 1 == len(missing):
            log(f"板块归属查询 {i + 1}/{len(missing)}")
        with open(SECTOR_CACHE, "w", encoding="utf-8") as f:
            json.dump(cache, f, ensure_ascii=False, indent=1)
    return cache


# ---------- 小工具 ----------
def _frame(df, t):
    """从多代码下载结果里取出某个代码的表；取不到或全是空值就返回空表"""
    try:
        sub = df[t]
    except (KeyError, TypeError):
        return pd.DataFrame()
    if not isinstance(sub, pd.DataFrame) or "Close" not in sub:
        return pd.DataFrame()
    return sub.dropna(subset=["Close"])


def _f(x, nd=4):
    """numpy 数值 / NaN → 普通 float 或 None，方便转成 JSON"""
    try:
        v = float(x)
    except (TypeError, ValueError):
        return None
    if math.isnan(v) or math.isinf(v):
        return None
    return round(v, nd)


def _pct(a, b):
    """a 相对 b 的涨跌幅（%）"""
    if a is None or not b:
        return None
    return (a / b - 1) * 100


def _before(series, session_date):
    """只保留 session_date 之前的历史（不含当天的半成品 K 线）"""
    return series[[d.date() < session_date for d in series.index]]


def _avg_volume(frame, session_date, n=30):
    hist = _before(frame["Volume"], session_date).tail(n)
    return float(hist.mean()) if len(hist) else None


def _rsi(closes, n=14):
    """RSI（Wilder 平滑）"""
    if len(closes) < n + 2:
        return None
    d = closes.diff().dropna()
    gain = d.clip(lower=0)
    loss = -d.clip(upper=0)
    ag = gain.ewm(alpha=1 / n, adjust=False).mean().iloc[-1]
    al = loss.ewm(alpha=1 / n, adjust=False).mean().iloc[-1]
    if al == 0:
        return 100.0
    return 100 - 100 / (1 + ag / al)


def market_status(now):
    """按美东时间判断交易时段（不含节假日）"""
    if now.weekday() >= 5:
        return {"code": "off", "label": "休市"}
    t = now.time()
    if dtime(4, 0) <= t < dtime(9, 30):
        return {"code": "pre", "label": "盘前"}
    if dtime(9, 30) <= t < dtime(16, 0):
        return {"code": "open", "label": "盘中"}
    if dtime(16, 0) <= t < dtime(20, 0):
        return {"code": "post", "label": "盘后"}
    return {"code": "off", "label": "休市"}


# ---------- 组装快照 ----------
def build_snapshot(holdings, meta, sectors, intra, daily, spy_sectors, fund_info):
    now = datetime.now(ET)
    etf_d, spy_d = _frame(daily, "SPMO"), _frame(daily, "SPY")
    etf_i, spy_i = _frame(intra, "SPMO"), _frame(intra, "SPY")
    if etf_d.empty or etf_i.empty:
        raise RuntimeError("没有取到 SPMO 行情（Yahoo 可能限流，稍后自动重试）")

    session_date = etf_i.index[-1].date()          # 分钟线所属的交易日
    etf_prev = _prev_close(etf_d, session_date)
    spy_prev = _prev_close(spy_d, session_date) if not spy_d.empty else None
    etf_last = float(etf_i["Close"].iloc[-1])

    # 日内：[分钟序号(0=09:30), SPMO 涨跌%, SPY 涨跌%]
    open_ts = etf_i.index[0].replace(hour=9, minute=30, second=0, microsecond=0)
    spy_on_etf = spy_i["Close"].reindex(etf_i.index, method="ffill") if not spy_i.empty else None
    points, last_spy = [], 0.0
    for ts, row in etf_i.iterrows():
        idx = int((ts - open_ts).total_seconds() // 60)
        if idx < 0 or idx > 389:
            continue
        if spy_on_etf is not None and spy_prev and not pd.isna(spy_on_etf.loc[ts]):
            last_spy = _pct(float(spy_on_etf.loc[ts]), spy_prev)
        points.append([idx, _f(_pct(float(row["Close"]), etf_prev), 3), _f(last_spy, 3)])

    etf = {
        "prevClose": _f(etf_prev, 2), "last": _f(etf_last, 2), "chg": _f(_pct(etf_last, etf_prev), 3),
        "open": _f(etf_i["Open"].iloc[0], 2), "high": _f(etf_i["High"].max(), 2), "low": _f(etf_i["Low"].min(), 2),
        "vol": _f(etf_i["Volume"].sum(), 0), "avgVol": _f(_avg_volume(etf_d, session_date), 0),
        "aum": fund_info.get("aum"), "expense": fund_info.get("expense"),
        "rsi": _f(_rsi(etf_d["Close"]), 1),
        "spy": _f(last_spy, 3),
    }

    # 成分股
    hs, scores = [], []
    for h in holdings:
        t = h["t"]
        d, i = _frame(daily, t), _frame(intra, t)
        item = {"t": t, "n": h["n"], "s": sectors.get(t, "OTH"), "w": h["w"], "px": None}
        if d.empty or len(d) < 30:
            hs.append(item)
            continue
        if not i.empty and i.index[-1].date() != session_date:   # 分钟线不是今天的，当作没有
            i = pd.DataFrame()
        c = d["Close"]
        hist = _before(c, session_date)
        if len(hist) < 20:
            hs.append(item)
            continue
        prev = float(hist.iloc[-1])
        last = float(i["Close"].iloc[-1]) if not i.empty else float(c.iloc[-1])
        n = len(hist)
        ma50, ma200 = float(hist.tail(50).mean()), float(hist.tail(200).mean())
        high52 = float(hist.max())
        ytd_base = hist[[dd.year < now.year for dd in hist.index]]
        avg_vol = _avg_volume(d, session_date)
        item.update({
            "px": _f(last, 2), "prev": _f(prev, 2), "chg": _f(_pct(last, prev), 3),
            "a50": bool(last > ma50), "a200": bool(last > ma200) if n >= 200 else None,
            "hi52": _f(min(0.0, _pct(last, high52)), 2), "newHigh": bool(last >= high52),
            "r5": _f(_pct(last, float(hist.iloc[-5])), 2) if n >= 5 else None,
            "r1m": _f(_pct(last, float(hist.iloc[-21])), 2) if n >= 21 else None,
            "r3m": _f(_pct(last, float(hist.iloc[-63])), 2) if n >= 63 else None,
            "ytd": _f(_pct(last, float(ytd_base.iloc[-1])), 2) if len(ytd_base) else None,
            "r1y": _f(_pct(last, float(hist.iloc[0])), 2) if n >= 200 else None,
            "volr": _f(float(i["Volume"].sum()) / avg_vol, 2) if (not i.empty and avg_vol) else None,
            "spark": [_f(_pct(float(v), prev), 3) for v in i["Close"].tail(24)] if not i.empty else [],
        })
        # 动量得分：近 12 个月剔除最近 1 个月的收益 ÷ 年化波动（S&P 动量指数的思路）
        if n >= 230:
            ret = float(hist.iloc[-21]) / float(hist.iloc[0]) - 1
            vol = float(hist.pct_change().std()) * math.sqrt(252)
            if vol > 0:
                item["momRaw"] = ret / vol
                scores.append(ret / vol)
        hs.append(item)
    # 动量 z 值：在成分股之间标准化
    if len(scores) >= 5:
        mu, sd = float(np.mean(scores)), float(np.std(scores)) or 1.0
        for item in hs:
            if "momRaw" in item:
                item["mom"] = _f((item.pop("momRaw") - mu) / sd, 2)
    for item in hs:
        item.pop("momRaw", None)
        item.setdefault("mom", None)

    # 日线序列（相对表现图用）
    common = etf_d.index.intersection(spy_d.index) if not spy_d.empty else etf_d.index
    daily_out = {
        "dates": [d.strftime("%Y-%m-%d") for d in common],
        "spmo": [_f(v, 3) for v in etf_d.loc[common, "Close"]],
        "spy": [_f(v, 3) for v in spy_d.loc[common, "Close"]] if not spy_d.empty else [],
    }

    valid = [x for x in hs if x["px"] is not None]
    return {
        "meta": {
            "generated_at": now.strftime("%Y-%m-%d %H:%M:%S"),
            "session_date": session_date.strftime("%Y-%m-%d"),
            "quote_time": etf_i.index[-1].strftime("%H:%M"),
            "source": "Yahoo Finance（yfinance）",
            "holdings_as_of": meta.get("as_of", ""),
            "holdings_source": meta.get("source", "holdings.csv"),
            "n_holdings": len(valid),
            "weight_sum": round(sum(x["w"] for x in valid), 2),
        },
        "market": market_status(now),
        "etf": etf,
        "intraday": points,
        "daily": daily_out,
        "holdings": hs,
        "spx_sectors": spy_sectors or {},
    }


def _prev_close(frame, session_date):
    hist = _before(frame["Close"], session_date)
    return float(hist.iloc[-1]) if len(hist) else float(frame["Close"].iloc[-1])


# ---------- 事件流 ----------
def update_alerts(alerts, snap, prev):
    """和上一帧比较，只在状态变化时提醒。alerts 最新在前，最多保留 30 条。"""
    now = datetime.now(ET).strftime("%H:%M:%S")

    def add(sev, text):
        alerts.insert(0, {"time": now, "sev": sev, "text": text})
        del alerts[30:]

    prev_map = {h["t"]: h for h in prev["holdings"]} if prev else {}
    for h in snap["holdings"]:
        if h["px"] is None:
            continue
        p = prev_map.get(h["t"])
        if h.get("newHigh") and not (p and p.get("newHigh")):
            add("watch", f"{h['t']} 创 52 周新高（{h['chg']:+.2f}%）")
        if p and p.get("a50") and not h.get("a50"):
            add("alert", f"{h['t']} 跌破 50 日均线，列入动量衰减观察")
        if p and p.get("a50") is False and h.get("a50"):
            add("info", f"{h['t']} 重新站上 50 日均线")
        if (h.get("volr") or 0) >= 2 and (not p or (p.get("volr") or 0) < 2):
            add("info", f"{h['t']} 成交量已达 30 日均量 {h['volr']:.1f} 倍")
    e, pe = snap["etf"], (prev["etf"] if prev else None)
    if e["chg"] is not None:
        for lvl in (1, 2):
            if abs(e["chg"]) >= lvl and (not pe or pe["chg"] is None or abs(pe["chg"]) < lvl):
                add("watch", f"SPMO 今日{'涨' if e['chg'] > 0 else '跌'}幅超过 {lvl}%（{e['chg']:+.2f}%）")
    if prev is None:
        add("info", f"已连接 {snap['meta']['source']}：SPMO {e['last']:.2f}（{e['chg']:+.2f}%），{snap['meta']['n_holdings']} 只持仓")
    return alerts
