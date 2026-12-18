"""
stock.py —— 个股详情。页面上点开某只股票时，server.py 调用 stock_detail() 按需计算，
供 /api/stock/<代码> 返回。

大部分数字直接取自已经算好的快照和日线，不再向 Yahoo 请求；只有两样按需取并缓存：
- 该股新闻（Yahoo RSS，缓存 10 分钟）
- 市值、市盈率、行业等基本面（yfinance info，缓存 1 天）
"""
import math
import threading
import time
from datetime import date, datetime

import numpy as np
import pandas as pd
import yfinance as yf

from data import ET, _frame, _f, _pct, _before, _rsi
from analysis import AI_CHAIN, SECTOR_NAME, _rss, _split_fix

NEWS_TTL = 600        # 秒：个股新闻缓存
INFO_TTL = 86400      # 秒：基本面缓存
_cache, _cache_lock = {}, threading.Lock()


def _cached(kind, t, ttl, fn, fallback):
    """简单的按代码缓存：过期才重新取；取失败返回 fallback 并缓存 60 秒，避免反复撞墙。"""
    key, now = (kind, t), time.time()
    with _cache_lock:
        hit = _cache.get(key)
        if hit and now - hit[0] < hit[2]:
            return hit[1]
    try:
        val, life = fn(), ttl
    except Exception:
        val, life = fallback, 60
    with _cache_lock:
        _cache[key] = (now, val, life)
    return val


def fetch_stock_news(t):
    url = f"https://feeds.finance.yahoo.com/rss/2.0/headline?s={t}&region=US&lang=en-US"
    items = sorted(_rss(url), key=lambda x: x["ts"], reverse=True)[:8]
    return [{"title": it["title"], "url": it["url"], "ts": it["ts"], "source": it["source"] or "Yahoo Finance"}
            for it in items]


def fetch_info(t):
    info = yf.Ticker(t).info or {}
    return {"name": info.get("longName") or info.get("shortName"),
            "industry": info.get("industry"), "sector": info.get("sector"),
            "mcap": info.get("marketCap"), "pe": _f(info.get("trailingPE"), 1),
            "fpe": _f(info.get("forwardPE"), 1), "dy": _f((info.get("dividendYield") or 0), 2)}


def _wins(last, hist, session):
    """last 相对 1、5、21、63 个交易日前、年初、一年前收盘的涨跌幅（%）"""
    n = len(hist)
    out = {}
    for k, d in (("d1", 1), ("d5", 5), ("d21", 21), ("d63", 63)):
        out[k] = _f(_pct(last, float(hist.iloc[-d])), 2) if n >= d else None
    out["d252"] = _f(_pct(last, float(hist.iloc[0])), 2) if n >= 240 else None     # 一年：日线表的第一天
    base = hist[[dd.year < session.year for dd in hist.index]]
    out["ytd"] = _f(_pct(last, float(base.iloc[-1])), 2) if len(base) else None
    return out


def _nan_list(s, nd=3):
    return [None if (v is None or (isinstance(v, float) and math.isnan(v))) else _f(v, nd) for v in s]


def stock_detail(t, snap, daily, styles, intra, market, earnings):
    """组装某只股票的详情。snap 是最新快照，daily / styles 是日线表，intra 是分钟线表。"""
    if snap is None:
        return None
    session = date.fromisoformat(snap["meta"]["session_date"])
    hold = next((h for h in snap["holdings"] if h["t"] == t), None)
    live = (market or {}).get("last") or {}

    d = _frame(daily, t) if daily is not None else pd.DataFrame()
    if d.empty and styles is not None:
        d = _frame(styles, t)
    if d.empty or len(d) < 30:
        return None
    hist_raw = _before(d["Close"], session)
    if hold and hold.get("px") is not None:
        last = float(hold["px"])
    elif live.get(t) is not None:
        last = float(live[t])
    else:
        last = float(d["Close"].iloc[-1])
    hist = _split_fix(last, hist_raw)
    prev = float(hist.iloc[-1])

    # ---- 日内分钟线（与持仓快照同一批下载）----
    points, vol_today = [], None
    i = _frame(intra, t) if intra is not None else pd.DataFrame()
    if not i.empty and i.index[-1].date() == session:
        open_ts = i.index[0].replace(hour=9, minute=30, second=0, microsecond=0)
        for ts, row in i.iterrows():
            idx = int((ts - open_ts).total_seconds() // 60)
            if 0 <= idx <= 389:
                points.append([idx, _f(_pct(float(row["Close"]), prev), 3)])
        vol_today = _f(i["Volume"].sum(), 0)

    # ---- 参照：SPMO 与 SPY 的日线和现价 ----
    def ref(sym, fallback_last):
        f = _frame(daily, sym) if daily is not None else pd.DataFrame()
        if f.empty and styles is not None:
            f = _frame(styles, sym)
        if f.empty:
            return pd.Series(dtype=float), None
        h = _before(f["Close"], session)
        lst = live.get(sym)
        lst = float(lst) if lst is not None else fallback_last
        return _split_fix(lst, h), lst

    etf = snap.get("etf") or {}
    spmo_hist, spmo_last = ref("SPMO", etf.get("last"))
    spy_prev = None
    spy_hist, spy_last = ref("SPY", None)
    if len(spy_hist):
        spy_prev = float(spy_hist.iloc[-1])
        if spy_last is None and etf.get("spy") is not None:
            spy_last = spy_prev * (1 + etf["spy"] / 100)

    wins = _wins(last, hist, session)
    spmo_w = _wins(spmo_last, spmo_hist, session) if spmo_last and len(spmo_hist) else {}
    spy_w = _wins(spy_last, spy_hist, session) if spy_last and len(spy_hist) else {}
    rel_spmo = {k: (None if (v is None or spmo_w.get(k) is None) else _f(v - spmo_w[k], 2)) for k, v in wins.items()}
    rel_spy = {k: (None if (v is None or spy_w.get(k) is None) else _f(v - spy_w[k], 2)) for k, v in wins.items()}

    # ---- 一年走势：收盘、50 / 200 日均线、SPMO、SPY（都把今天的现价接在末尾）----
    idx = hist.index
    closes = pd.concat([hist, pd.Series([last], index=[pd.Timestamp(session)])])
    ma50 = closes.rolling(50).mean()
    ma200 = closes.rolling(200).mean()
    spmo_s = pd.concat([spmo_hist.reindex(idx), pd.Series([spmo_last], index=[pd.Timestamp(session)])]) if spmo_last else None
    spy_s = pd.concat([spy_hist.reindex(idx), pd.Series([spy_last], index=[pd.Timestamp(session)])]) if spy_last else None
    series = {"dates": [x.strftime("%Y-%m-%d") for x in closes.index],
              "close": _nan_list(closes), "ma50": _nan_list(ma50), "ma200": _nan_list(ma200),
              "spmo": _nan_list(spmo_s) if spmo_s is not None else [],
              "spy": _nan_list(spy_s) if spy_s is not None else []}

    # ---- 体检：均线、52 周高低、RSI、贝塔、波动、回撤、相关 ----
    n = len(hist)
    m50 = float(hist.tail(50).mean()) if n >= 50 else None
    m200 = float(hist.tail(200).mean()) if n >= 200 else None
    hi52, lo52 = float(hist.max()), float(hist.min())
    beta = corr_spmo = vol = None
    if len(spy_hist) >= 60:
        rr = pd.concat([hist.rename("s"), spy_hist.rename("spy"), spmo_hist.rename("spmo")], axis=1).dropna().pct_change().dropna()
        if len(rr) >= 60:
            beta = float(rr["s"].cov(rr["spy"]) / rr["spy"].var()) if rr["spy"].var() > 0 else None
            corr_spmo = float(rr["s"].corr(rr["spmo"]))
            vol = float(rr["s"].std() * math.sqrt(252) * 100)
    mdd = float(((closes / closes.cummax()) - 1).min() * 100)
    avg_vol = float(_before(d["Volume"], session).tail(30).mean()) if "Volume" in d else None
    health = {
        "ma50": _f(_pct(last, m50), 1) if m50 else None, "ma200": _f(_pct(last, m200), 1) if m200 else None,
        "hi52": _f(min(0.0, _pct(last, max(hi52, last))), 1), "lo52": _f(_pct(last, lo52), 1),
        "hi52_date": hist.idxmax().strftime("%Y-%m-%d"), "lo52_date": hist.idxmin().strftime("%Y-%m-%d"),
        "rsi": _f(_rsi(closes), 1), "beta": _f(beta, 2), "corr_spmo": _f(corr_spmo, 2), "vol": _f(vol, 1),
        "mdd": _f(mdd, 1), "avg_vol": _f(avg_vol, 0), "vol_today": vol_today,
        "volr": _f(vol_today / avg_vol, 2) if (vol_today and avg_vol) else None,
    }

    # ---- 在 SPMO 里的角色 ----
    role = None
    if hold:
        by_w = sorted([h for h in snap["holdings"] if h.get("px") is not None], key=lambda h: -h["w"])
        rank_w = next((k + 1 for k, h in enumerate(by_w) if h["t"] == t), None)
        with_mom = sorted([h for h in by_w if h.get("mom") is not None], key=lambda h: -h["mom"])
        rank_m = next((k + 1 for k, h in enumerate(with_mom) if h["t"] == t), None)
        terc = None
        if rank_m and with_mom:
            q = rank_m / len(with_mom)
            terc = "高动量三分之一" if q <= 1 / 3 else "中间三分之一" if q <= 2 / 3 else "低动量三分之一"
        ed = (earnings or {}).get(t)
        days_e = None
        if ed:
            try:
                days_e = (date.fromisoformat(ed) - datetime.now(ET).date()).days
            except ValueError:
                pass
        role = {"w": hold["w"], "rank_w": rank_w, "n": len(by_w),
                "contrib_d1": _f(hold["w"] * hold["chg"], 1) if hold.get("chg") is not None else None,
                "contrib_d21": _f(hold["w"] * hold["r1m"], 0) if hold.get("r1m") is not None else None,
                "mom": hold.get("mom"), "rank_m": rank_m, "n_m": len(with_mom), "tercile": terc,
                "a50": hold.get("a50"), "a200": hold.get("a200"),
                "earnings": ed, "days_to_earnings": days_e}

    info = _cached("info", t, INFO_TTL, lambda: fetch_info(t), {})
    news = _cached("news", t, NEWS_TTL, lambda: fetch_stock_news(t), [])
    return {
        "t": t, "name": (hold or {}).get("n") or info.get("name") or t,
        "sector": SECTOR_NAME.get((hold or {}).get("s"), None) if hold else info.get("sector"),
        "ai": AI_CHAIN.get(t), "held": bool(hold),
        "px": _f(last, 2), "prev": _f(prev, 2), "chg": _f(_pct(last, prev), 2),
        "session": session.isoformat(), "quote_time": snap["meta"].get("quote_time"),
        "etf_chg": etf.get("chg"), "spy_chg": etf.get("spy"),
        "wins": wins, "rel_spmo": rel_spmo, "rel_spy": rel_spy,
        "intraday": points, "series": series, "health": health, "role": role,
        "info": info, "news": news,
    }
