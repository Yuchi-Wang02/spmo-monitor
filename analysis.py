"""
analysis.py —— 市场概览、热点新闻、财报日历、组合指标，以及按数据自动生成的中文解读与看点。

server.py 先用 data.build_snapshot() 生成基础快照，再调用这里的 enrich() 把这些内容补进去。
所有解读都是"按数字套句子"的规则文本，不调用任何 AI 接口，内容完全可追溯到页面上的数据。
"""
import email.utils
import json
import math
import os
import re
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta

import numpy as np
import pandas as pd
import yfinance as yf

from data import ET as ET_TZ, _f, _frame, _pct, _before
import commentary_en

HERE = os.path.dirname(os.path.abspath(__file__))
EARN_CACHE = os.path.join(HERE, "earnings_cache.json")

SECTOR_NAME = {"IT": "信息技术", "FIN": "金融", "IND": "工业", "CD": "可选消费", "COM": "通信服务",
               "HC": "医疗保健", "CS": "必需消费", "UT": "公用事业", "EN": "能源", "MAT": "材料",
               "RE": "房地产", "OTH": "其他"}
# 主要指数：代码、显示名、变化的表示方式（pct=百分比，pts=点数，bp=基点）
INDEX_DEFS = [("^GSPC", "标普 500", "pct"), ("^NDX", "纳指 100", "pct"), ("^DJI", "道指", "pct"),
              ("^RUT", "罗素 2000", "pct"), ("^VIX", "VIX 波动率", "pts"), ("^TNX", "10 年期美债", "bp")]
# 板块 ETF → 板块代码（用来看"今天哪些板块在涨"）
SECTOR_ETF = {"XLK": "IT", "XLF": "FIN", "XLV": "HC", "XLE": "EN", "XLI": "IND", "XLY": "CD",
              "XLP": "CS", "XLU": "UT", "XLB": "MAT", "XLRE": "RE", "XLC": "COM"}
WEEKDAY = "周一 周二 周三 周四 周五 周六 周日".split()

# ---------- 风格轮动：对象定义 ----------
# 风格 / 主题 ETF：代码、显示名、分组（self=SPMO 自己，bench=基准，style=风格，theme=主题）
STYLE_DEFS = [("SPMO", "SPMO 动量", "self"), ("MTUM", "MTUM 动量", "style"), ("SPY", "标普 500", "bench"),
              ("RSP", "标普等权", "style"), ("QQQ", "纳指 100", "bench"), ("DIA", "道指", "bench"),
              ("IWM", "罗素 2000", "style"), ("VTV", "价值", "style"), ("VUG", "成长", "style"),
              ("SPLV", "低波动", "style"), ("SPHB", "高贝塔", "style"),
              ("SMH", "半导体", "theme"), ("IGV", "软件", "theme")]
# AI 数据中心链：代码 → 环节。用来把持仓分成"AI 链"和"其他"，并观察几只不在持仓里的风向标
AI_CHAIN = {
    "NVDA": "芯片", "AVGO": "芯片", "AMD": "芯片", "INTC": "芯片", "MRVL": "芯片", "ADI": "芯片", "MPWR": "芯片",
    "MU": "存储", "SNDK": "存储", "WDC": "存储", "STX": "存储", "NTAP": "存储",
    "LRCX": "设备", "AMAT": "设备", "KLAC": "设备", "TER": "设备",
    "ANET": "网络", "CIEN": "光网络", "LITE": "光模块", "COHR": "光模块", "GLW": "光纤",
    "DELL": "服务器", "SMCI": "服务器", "HPE": "服务器", "FLEX": "制造",
    "VRT": "电力冷却", "GEV": "电力设备", "ETN": "电力设备", "CEG": "核电", "VST": "电力", "NRG": "电力",
    "PWR": "基建", "FIX": "机电", "JCI": "冷却", "CMI": "备用电源", "CAT": "基建设备",
    "ORCL": "云", "MSFT": "云", "GOOGL": "云", "GOOG": "云", "AMZN": "云", "META": "应用", "PLTR": "AI 软件",
}
AI_BELLWETHERS = ["NVDA", "AVGO", "VRT", "GEV", "MSFT", "AMZN", "ORCL", "ANET", "META", "CEG"]   # 不在持仓也看
STYLE_TICKERS = [d[0] for d in STYLE_DEFS] + list(SECTOR_ETF) + AI_BELLWETHERS


# ---------- 市场概览 ----------
def fetch_market():
    """主要指数、11 个板块 ETF、风格 ETF 与 AI 链风向标的最新价（盘中就是实时的半成品 K 线）"""
    syms = [d[0] for d in INDEX_DEFS] + list(SECTOR_ETF) + [t for t in STYLE_TICKERS if t not in SECTOR_ETF]
    df = yf.download(syms, period="5d", interval="1d", group_by="ticker",
                     auto_adjust=False, progress=False, threads=True)
    out = {"indices": [], "sectors": {}, "as_of": None, "last": {}}
    for sym in STYLE_TICKERS:                    # 风格轮动模块要用的实时现价
        c = _frame(df, sym)
        if len(c):
            out["last"][sym] = float(c["Close"].iloc[-1])
    for sym, name, kind in INDEX_DEFS:
        c = _frame(df, sym)
        if len(c) < 2:
            continue
        last, prev = float(c["Close"].iloc[-1]), float(c["Close"].iloc[-2])
        if kind == "pct":
            chg = _pct(last, prev)
        elif kind == "pts":
            chg = last - prev
        else:                       # ^TNX 本身就是百分数形式的收益率，变化换算成基点
            chg = (last - prev) * 100
        out["indices"].append({"sym": sym, "name": name, "kind": kind, "last": _f(last, 2), "chg": _f(chg, 2)})
        out["as_of"] = c.index[-1].strftime("%Y-%m-%d")
    for sym, code in SECTOR_ETF.items():
        c = _frame(df, sym)
        if len(c) >= 2:
            out["sectors"][code] = _f(_pct(float(c["Close"].iloc[-1]), float(c["Close"].iloc[-2])), 2)
    return out


# ---------- 热点新闻 ----------
NEWS_HEADERS = {"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X) SPMO-Monitor/1.0"}
GENERIC_WORDS = {"the", "inc", "corp", "group", "bank", "general", "american", "united", "global",
                 "first", "international", "holdings", "technology", "technologies", "financial", "co"}


def _rss(url):
    req = urllib.request.Request(url, headers=NEWS_HEADERS)
    raw = urllib.request.urlopen(req, timeout=15).read()
    items = []
    for it in ET.fromstring(raw).findall(".//item"):
        title = (it.findtext("title") or "").strip()
        if not title:
            continue
        try:
            ts = int(email.utils.parsedate_to_datetime(it.findtext("pubDate") or "").timestamp())
        except Exception:
            ts = int(time.time())
        items.append({"title": title, "url": (it.findtext("link") or "").strip(), "ts": ts,
                      "source": (it.findtext("source") or "").strip()})
    return items


def _name_key(name):
    """公司名的第一个有意义的词（Micron、Alphabet……），用来在标题里认出是哪只持仓"""
    for w in re.split(r"[\s,./&-]+", name):
        if len(w) >= 4 and w.lower() not in GENERIC_WORDS:
            return w
    return None


def fetch_news(holdings, prev_snapshot, log=print):
    """Yahoo RSS：前 15 大权重 + 当日异动前 5；Google News：中文与英文大盘新闻。按时间倒序，最多 40 条。"""
    by_w = sorted(holdings, key=lambda h: h["w"], reverse=True)[:15]
    movers = []
    if prev_snapshot:
        live = [h for h in prev_snapshot.get("holdings", []) if h.get("chg") is not None]
        movers = sorted(live, key=lambda h: abs(h["chg"]), reverse=True)[:5]
    picked, seen_t = [], set()
    for h in by_w + movers:
        if h["t"] not in seen_t:
            seen_t.add(h["t"])
            picked.append({"t": h["t"], "n": h["n"], "key": _name_key(h["n"])})
    out, seen = [], set()

    def add(items, kind, tagger, default_source):
        for it in items:
            key = re.sub(r"\W+", "", it["title"].lower())[:70]
            if key in seen:
                continue
            seen.add(key)
            title = it["title"]
            if kind == "market" and " - " in title:
                title = title.rsplit(" - ", 1)[0]          # Google News 的标题带 " - 来源" 后缀
            out.append({"title": title, "url": it["url"], "ts": it["ts"],
                        "source": it["source"] or default_source, "kind": kind, "tags": tagger(it["title"])})

    def tag_all(title):
        """在标题里认出提到的持仓（代码整词匹配，或公司名的关键词）"""
        return [b["t"] for b in picked
                if re.search(r"\b" + re.escape(b["t"]) + r"\b", title) or (b["key"] and b["key"] in title)][:4]

    for i in range(0, len(picked), 5):
        batch = picked[i:i + 5]
        url = ("https://feeds.finance.yahoo.com/rss/2.0/headline?s="
               + ",".join(b["t"] for b in batch) + "&region=US&lang=en-US")

        try:
            add(_rss(url), "holding", tag_all, "Yahoo Finance")
        except Exception as exc:
            log(f"持仓新闻获取失败（{','.join(b['t'] for b in batch)}）：{exc}")
    for q, lang in (("美股 标普500", "zh"), ("stock market today S&P 500", "en")):
        url = ("https://news.google.com/rss/search?q=" + urllib.parse.quote(q)
               + ("&hl=zh-CN&gl=CN&ceid=CN:zh-Hans" if lang == "zh" else "&hl=en-US&gl=US&ceid=US:en"))
        try:
            add(_rss(url)[:12], "market", lambda _t: [], "Google News")
        except Exception as exc:
            log(f"大盘新闻获取失败（{lang}）：{exc}")
    out.sort(key=lambda x: x["ts"], reverse=True)
    return out[:40]


# ---------- 财报日历 ----------
def fetch_earnings(tickers, log=print):
    """每只持仓的下一次财报日期；每天只查一次，结果缓存到 earnings_cache.json"""
    today = datetime.now(ET_TZ).date().isoformat()
    cache = {}
    if os.path.exists(EARN_CACHE):
        with open(EARN_CACHE, encoding="utf-8") as f:
            cache = json.load(f)
    if cache.get("date") == today and set(cache.get("dates", {})) >= set(tickers):
        return cache["dates"]

    def one(t):
        try:
            ed = (yf.Ticker(t).calendar or {}).get("Earnings Date") or []
            return t, (str(ed[0])[:10] if ed else None)
        except Exception:
            return t, None

    dates = dict(cache.get("dates", {}))
    with ThreadPoolExecutor(max_workers=8) as ex:
        for t, d in ex.map(one, tickers):
            dates[t] = d
    with open(EARN_CACHE, "w", encoding="utf-8") as f:
        json.dump({"date": today, "dates": dates}, f, ensure_ascii=False, indent=1)
    log(f"财报日历已更新：{sum(1 for v in dates.values() if v)} 只有日期")
    return dates


# ---------- 组合指标 ----------
def portfolio_stats(daily, valid_holdings):
    """过去一年 SPMO 相对 SPY 的风险收益特征，以及持仓集中度"""
    e, s = _frame(daily, "SPMO"), _frame(daily, "SPY")
    if e.empty or s.empty:
        return {}
    common = e.index.intersection(s.index)
    ce, cs = e.loc[common, "Close"], s.loc[common, "Close"]
    re_, rs = ce.pct_change().dropna(), cs.pct_change().dropna()
    if len(re_) < 60:
        return {}
    var = float(np.var(rs, ddof=1))
    beta = float(np.cov(re_, rs)[0, 1]) / var if var else None
    corr = float(np.corrcoef(re_, rs)[0, 1])
    peak = ce.cummax()
    mdd = float(((ce / peak) - 1).min() * 100)
    up, dn = rs > 0, rs < 0
    up_cap = float(re_[up].mean() / rs[up].mean() * 100) if up.any() and rs[up].mean() else None
    dn_cap = float(re_[dn].mean() / rs[dn].mean() * 100) if dn.any() and rs[dn].mean() else None
    weights = sorted([h["w"] for h in valid_holdings], reverse=True)
    tot = sum(weights) or 1.0
    hhi = sum((w / tot) ** 2 for w in weights)
    return {
        "beta": _f(beta, 2), "corr": _f(corr, 2),
        "te": _f(float((re_ - rs).std()) * math.sqrt(252) * 100, 1),
        "vol_e": _f(float(re_.std()) * math.sqrt(252) * 100, 1), "vol_s": _f(float(rs.std()) * math.sqrt(252) * 100, 1),
        "ret_e": _f((float(ce.iloc[-1]) / float(ce.iloc[0]) - 1) * 100, 1),
        "ret_s": _f((float(cs.iloc[-1]) / float(cs.iloc[0]) - 1) * 100, 1),
        "mdd": _f(mdd, 1), "up_cap": _f(up_cap, 0), "dn_cap": _f(dn_cap, 0),
        "hit": _f(float((np.sign(re_) == np.sign(rs)).mean() * 100), 0),
        "top10": _f(sum(weights[:10]) / tot * 100, 1), "eff_n": _f(1 / hhi, 0) if hhi else None,
        "n": len(valid_holdings), "days": int(len(re_)),
        "start": common[0].strftime("%Y-%m-%d"), "end": common[-1].strftime("%Y-%m-%d"),
    }


# ---------- 文字解读 ----------
def _ud(v):
    return "涨" if v > 0 else "跌"


def _third_friday(y, m):
    d = date(y, m, 1)
    return d + timedelta(days=(4 - d.weekday()) % 7 + 14)


def next_rebalance(today):
    y = today.year
    return next(d for d in (_third_friday(y, 3), _third_friday(y, 9), _third_friday(y + 1, 3)) if d > today)


def _active_weights(hs, spy_sectors):
    sums = {}
    tot = sum(h["w"] for h in hs) or 1.0
    for h in hs:
        sums[h["s"]] = sums.get(h["s"], 0.0) + h["w"]
    keys = set(sums) | set(spy_sectors or {})
    return sorted(((k, sums.get(k, 0) / tot * 100 - (spy_sectors or {}).get(k, 0)) for k in keys),
                  key=lambda kv: kv[1], reverse=True)


def market_commentary(market, etf, hs):
    if not market or not market.get("indices"):
        return "市场数据暂不可用。"
    idx = {i["sym"]: i for i in market["indices"]}
    g, n, r, v, y = (idx.get(k) for k in ("^GSPC", "^NDX", "^RUT", "^VIX", "^TNX"))
    parts = []
    if g and n:
        s = f"标普 500 {_ud(g['chg'])} {abs(g['chg']):.2f}%，纳指 100 {_ud(n['chg'])} {abs(n['chg']):.2f}%"
        if r:
            s += f"，罗素 2000 {_ud(r['chg'])} {abs(r['chg']):.2f}%"
        if g["chg"] * n["chg"] > 0 and abs(n["chg"]) > abs(g["chg"]) * 1.5:
            s += "，大盘科技股的波动明显大于整体"
        parts.append(s + "。")
    if v:
        level = ("低位，市场情绪平稳" if v["last"] < 15 else "温和区间" if v["last"] < 20
                 else "偏高，避险情绪升温" if v["last"] < 30 else "恐慌区")
        parts.append(f"VIX 报 {v['last']:.1f}（{v['chg']:+.1f} 点），处于{level}；")
    if y:
        parts.append(f"10 年期美债收益率 {y['last']:.2f}%（{y['chg']:+.0f} bp）。")
    secs = market.get("sectors") or {}
    if secs:
        order = sorted(secs.items(), key=lambda kv: kv[1], reverse=True)
        up = "、".join(f"{SECTOR_NAME.get(k, k)} {val:+.1f}%" for k, val in order[:2])
        dn = "、".join(f"{SECTOR_NAME.get(k, k)} {val:+.1f}%" for k, val in order[-2:])
        parts.append(f"板块上，{up} 领先，{dn} 垫底。")
    live = [h for h in hs if h.get("px") is not None and h.get("chg") is not None]
    if etf and etf.get("chg") is not None and live:
        rel = etf["chg"] - (etf.get("spy") or 0)
        contrib = sorted(((h["t"], h["w"] * h["chg"]) for h in live), key=lambda x: x[1])
        neg = "、".join(f"{t}（{c:+.0f} bp）" for t, c in contrib[:2] if c < 0)
        pos = "、".join(f"{t}（{c:+.0f} bp）" for t, c in contrib[-2:][::-1] if c > 0)
        s = f"SPMO {_ud(etf['chg'])} {abs(etf['chg']):.2f}%，{'跑赢' if rel >= 0 else '跑输'} SPY {abs(rel):.2f} pp"
        if neg:
            s += f"，拖累主要来自 {neg}"
        if pos:
            s += f"，{pos} 提供支撑"
        parts.append(s + "。")
        tot = sum(h["w"] for h in live) or 1.0
        it_w = sum(h["w"] for h in live if h["s"] == "IT") / tot * 100
        if "IT" in secs:
            parts.append(f"组合约 {it_w:.0f}% 的权重在信息技术板块，该板块今日 {secs['IT']:+.1f}%，是 SPMO 相对大盘表现的主要来源。")
    return "".join(parts)


def portfolio_commentary(stats, hs, spy_sectors, days_to_rb):
    if not stats:
        return "历史数据不足，暂时无法计算组合指标。"
    s = stats
    conc = "集中度偏高" if s["top10"] > 45 else "集中度适中" if s["top10"] > 30 else "持仓相对分散"
    parts = [f"组合当前 {s['n']} 只持仓，前十大占 {s['top10']:.0f}%，有效持股数约 {s['eff_n']:.0f} 只，{conc}。"]
    act = _active_weights(hs, spy_sectors)
    if act:
        (k1, v1), (k2, v2) = act[0], act[-1]
        parts.append(f"板块上最超配{SECTOR_NAME.get(k1, k1)}（{v1:+.0f} pp），最低配{SECTOR_NAME.get(k2, k2)}（{v2:+.0f} pp），"
                     f"这就是动量因子此刻押注的方向。")
    parts.append(f"过去 {s['days']} 个交易日，贝塔 {s['beta']:.2f}、与 SPY 相关性 {s['corr']:.2f}、跟踪误差 {s['te']:.1f}%；"
                 f"SPMO 累计 {s['ret_e']:+.1f}%，SPY {s['ret_s']:+.1f}%，超额 {s['ret_e'] - s['ret_s']:+.1f} pp。")
    if s.get("up_cap") is not None and s.get("dn_cap") is not None:
        style = "进攻性强于防守，牛市放大收益" if s["up_cap"] > s["dn_cap"] else "下跌时跟跌更多，需要留意回撤"
        parts.append(f"年化波动 {s['vol_e']:.1f}%（SPY {s['vol_s']:.1f}%），期间最大回撤 {s['mdd']:.1f}%；"
                     f"上涨日捕获 {s['up_cap']:.0f}%、下跌日捕获 {s['dn_cap']:.0f}%，{style}。")
    live = [h for h in hs if h.get("px") is not None]
    a50 = [h["a50"] for h in live if h.get("a50") is not None]
    near = [h["hi52"] >= -5 for h in live if h.get("hi52") is not None]
    weak = sorted((h for h in live if h.get("mom") is not None), key=lambda h: h["mom"])[:3]
    if a50 and near:
        parts.append(f"动量健康度：{sum(a50) / len(a50) * 100:.0f}% 的持仓站上 50 日均线，{sum(near) / len(near) * 100:.0f}% 距 52 周高不足 5%"
                     + (f"；z 值最低的 {'、'.join(h['t'] for h in weak)} 可能在 {days_to_rb} 天后的再平衡被剔除。" if weak else "。"))
    return "".join(parts)


def watchpoints(earnings, hs, market, stats, today, days_to_rb, rb_date):
    """看点：未来两周财报、再平衡、波动率与集中度提示"""
    items = []
    live = {h["t"]: h for h in hs if h.get("px") is not None}
    upcoming = []
    for t, d in (earnings or {}).items():
        if not d or t not in live:
            continue
        try:
            dd = date.fromisoformat(d)
        except ValueError:
            continue
        if 0 <= (dd - today).days <= 14:
            upcoming.append((dd, live[t]))
    upcoming.sort(key=lambda x: (x[0], -x[1]["w"]))          # 先按日期，再按权重从大到小
    for dd, h in upcoming[:8]:
        when = ("今日 " if dd == today else "明日 " if (dd - today).days == 1 else f"{dd.month:02d}-{dd.day:02d} ") + WEEKDAY[dd.weekday()]
        items.append({"when": when, "sev": "watch" if h["w"] >= 1.5 else "info",
                      "text": f"{h['t']} 财报（{h['n']}，权重 {h['w']:.1f}%）", "ts": dd.isoformat()})
    weak = sorted((h for h in live.values() if h.get("mom") is not None), key=lambda h: h["mom"])[:3]
    items.append({"when": f"{rb_date.month:02d}-{rb_date.day:02d} {WEEKDAY[rb_date.weekday()]}", "sev": "info",
                  "text": f"半年度再平衡生效（{days_to_rb} 天后）" + (f"，当前动量最弱：{'、'.join(h['t'] for h in weak)}" if weak else ""),
                  "ts": rb_date.isoformat()})
    idx = {i["sym"]: i for i in (market or {}).get("indices", [])}
    v = idx.get("^VIX")
    if v and v["last"] >= 20:
        items.append({"when": "现在", "sev": "alert" if v["last"] >= 30 else "watch",
                      "text": f"VIX {v['last']:.1f}，波动放大；动量策略在高波动期回撤往往更深", "ts": today.isoformat()})
    contribs = sorted((abs(h["w"] * h["chg"]) for h in live.values() if h.get("chg") is not None), reverse=True)
    tot = sum(contribs) or 1.0
    top10 = sum(contribs[:10]) / tot * 100
    if top10 >= 60:
        items.append({"when": "今日", "sev": "info", "text": f"前十大贡献占比 {top10:.0f}%，今天的涨跌由少数重仓股主导", "ts": today.isoformat()})
    near = [h for h in live.values() if h.get("hi52") is not None and h["hi52"] >= -5]
    if live:
        share = len(near) / len(live) * 100
        items.append({"when": "今日", "sev": "info" if share >= 30 else "watch",
                      "text": f"{len(near)} 只持仓距 52 周高不足 5%（{share:.0f}%），动量扩散{'良好' if share >= 30 else '不足'}", "ts": today.isoformat()})
    if stats and stats.get("top10", 0) > 45:
        items.append({"when": "结构", "sev": "info", "text": f"前十大权重 {stats['top10']:.0f}%，单只重仓股的财报会明显影响 ETF", "ts": today.isoformat()})
    return items


# ---------- 风格轮动与分化 ----------
WINDOWS = (("d1", 1), ("d5", 5), ("d21", 21), ("d63", 63))          # 区间：今日、5 日、21 日、63 日
HOLD_KEY = {"d1": "chg", "d5": "r5", "d21": "r1m", "d63": "r3m"}     # 持仓快照里对应的字段


def _ret_windows(last, hist):
    """last 相对 hist 里 1、5、21、63 个交易日前收盘的涨跌幅（%）"""
    n = len(hist)
    return {k: (_f(_pct(last, float(hist.iloc[-d])), 2) if n >= d else None) for k, d in WINDOWS}


SPLIT_RATIOS = (2, 3, 4, 5, 6, 8, 10, 20)   # 常见的拆股 / 合股倍数


def _split_fix(last, hist):
    """拆股当天的保护：现价已经按新股本报价，而日线历史还没调整时，
    现价 ÷ 昨收会接近 1/k（k 拆 1）或 k（k 合 1），这时把历史按同一倍数折算。"""
    if last is None or len(hist) == 0:
        return hist
    prev = float(hist.iloc[-1])
    if not prev or prev <= 0:
        return hist
    ratio = last / prev
    for k in SPLIT_RATIOS:
        if abs(ratio * k - 1) < 0.15:       # 1 拆 k：历史价格 ÷ k
            return hist / k
        if abs(ratio / k - 1) < 0.15:       # k 合 1：历史价格 × k
            return hist * k
    return hist


def _hist(src, t, session, last=None):
    """某代码 session 当天之前的日线收盘序列（去掉当天的半成品 K 线）。
    传入现价 last 时，会顺带做拆股保护。"""
    c = _frame(src, t)
    h = _before(c["Close"], session) if not c.empty else pd.Series(dtype=float)
    return _split_fix(last, h)


def _rank_corr(xs, ys):
    """Spearman 秩相关：先排名再算普通相关，不依赖 scipy"""
    a, b = pd.Series(xs).rank(), pd.Series(ys).rank()
    return _f(float(a.corr(b)), 2)


def rotation_stats(snap, daily, styles, market):
    """风格 ETF 强弱、相对 SPY 的强弱序列、持仓离散度、动量反转检验、AI 链拆分。

    现价来自每分钟的 market["last"]（与持仓快照同一时刻），历史来自半小时刷新的日线。"""
    out = {"styles": [], "sectors": {}, "rs": {}, "dispersion": {}, "reversal": {}, "ai": {}}
    if styles is None or daily is None:
        return out
    session = date.fromisoformat(snap["meta"]["session_date"])
    live = (market or {}).get("last") or {}

    def last_of(t):
        if live.get(t) is not None:
            return float(live[t])
        c = _frame(styles, t)
        return float(c["Close"].iloc[-1]) if len(c) else None

    # 1) 风格 / 主题 ETF 与板块 ETF 的区间涨跌、距一年高点
    for t, name, group in STYLE_DEFS:
        last = last_of(t)
        hist = _hist(styles, t, session, last)
        if last is None or len(hist) < 22:
            continue
        hi = float(hist.max())
        out["styles"].append({"t": t, "name": name, "group": group, "last": _f(last, 2), **_ret_windows(last, hist),
                              "dd": _f(min(0.0, _pct(last, max(hi, last))), 2),
                              "hi_date": session.isoformat() if last >= hi else hist.idxmax().strftime("%Y-%m-%d")})
    for t, code in SECTOR_ETF.items():
        last = last_of(t)
        hist = _hist(styles, t, session, last)
        if last is not None and len(hist) >= 22:
            out["sectors"][code] = {"t": t, **_ret_windows(last, hist)}

    # 2) 相对 SPY 的强弱序列（ETF ÷ SPY，页面上再换算成起点 = 100）
    spy_last = last_of("SPY")
    spy_hist = _hist(styles, "SPY", session, spy_last)
    if len(spy_hist) and spy_last:
        series = {}
        for t in ("SPMO", "RSP", "SPLV", "SMH"):
            last = last_of(t)
            h = _hist(styles, t, session, last).reindex(spy_hist.index)
            if last is None or h.isna().all():
                continue
            series[t] = [None if (pd.isna(a) or pd.isna(b)) else _f(a / b, 4) for a, b in zip(h, spy_hist)] + [_f(last / spy_last, 4)]
        out["rs"] = {"dates": [d.strftime("%Y-%m-%d") for d in spy_hist.index] + [session.isoformat()], "series": series}

    # 3) 持仓单日收益的横截面标准差（分化度），以及板块 ETF 当日最大最小差
    hs = snap["holdings"]
    valid = [h for h in hs if h.get("px") is not None and h.get("chg") is not None]
    cols = {h["t"]: _hist(daily, h["t"], session) for h in valid}
    cols = {t: c for t, c in cols.items() if len(c) >= 30}
    if len(cols) >= 10:
        rets = pd.DataFrame(cols).pct_change().iloc[1:] * 100
        dh = rets.std(axis=1, ddof=1).dropna()
        today = float(np.std([h["chg"] for h in valid], ddof=1))
        allv = list(dh) + [today]
        sec_cols = {t: _hist(styles, t, session) for t in SECTOR_ETF}
        sec_cols = {t: c for t, c in sec_cols.items() if len(c) >= 30}
        sec_hist = None
        if len(sec_cols) >= 8:
            sr = pd.DataFrame(sec_cols).pct_change().iloc[1:] * 100
            sec_hist = (sr.max(axis=1) - sr.min(axis=1)).reindex(dh.index)
        sec_vals = [v for v in ((market or {}).get("sectors") or {}).values() if v is not None]
        sec_today = (max(sec_vals) - min(sec_vals)) if len(sec_vals) >= 8 else None
        sec_all = ([v for v in sec_hist.dropna()] + [sec_today]) if (sec_hist is not None and sec_today is not None) else []
        out["dispersion"] = {
            "dates": [d.strftime("%Y-%m-%d") for d in dh.index] + [session.isoformat()],
            "values": [_f(v, 2) for v in dh] + [_f(today, 2)],
            "sec_range": ([_f(v, 2) for v in sec_hist] + [_f(sec_today, 2)]) if sec_hist is not None else [],
            "today": _f(today, 2), "avg_1y": _f(float(np.mean(allv)), 2),
            "pct_rank": _f(sum(1 for v in allv if v <= today) / len(allv) * 100, 0),
            "avg_10d": _f(float(np.mean(allv[-10:])), 2),
            "avg_prev_60d": _f(float(np.mean(allv[-70:-10])), 2) if len(allv) >= 70 else None,
            "sec_today": _f(sec_today, 2),
            "sec_avg_1y": _f(float(np.mean(sec_all)), 2) if sec_all else None,
            "sec_pct_rank": _f(sum(1 for v in sec_all if v <= sec_today) / len(sec_all) * 100, 0) if sec_all else None,
            "n": len(cols),
        }

    # 4) 动量反转检验：过去 12−1 月的动量 vs 近期收益，在持仓之间做秩相关和分组对比
    rows = []
    for h in valid:
        c = cols.get(h["t"])
        if c is not None and len(c) >= 230:
            rows.append((float(c.iloc[-21]) / float(c.iloc[0]) - 1, h))     # 12−1 月收益，与动量得分的分子相同
    if len(rows) >= 20:
        order = sorted(rows, key=lambda x: x[0])
        k = len(order) // 3
        lo, hi = order[:k], order[-k:]
        rev = {"n": len(rows)}
        for key, _ in WINDOWS:
            fld = HOLD_KEY[key]
            pairs = [(m, h[fld]) for m, h in rows if h.get(fld) is not None]
            top = [h[fld] for _, h in hi if h.get(fld) is not None]
            bot = [h[fld] for _, h in lo if h.get(fld) is not None]
            rev[key] = {"rho": _rank_corr([p[0] for p in pairs], [p[1] for p in pairs]) if len(pairs) >= 20 else None,
                        "n": len(pairs), "top": _f(float(np.mean(top)), 1) if top else None,
                        "bottom": _f(float(np.mean(bot)), 1) if bot else None}
        out["reversal"] = rev

    # 5) AI 数据中心链 vs 其余持仓（权重加权），以及风向标表
    ai = [h for h in valid if h["t"] in AI_CHAIN]
    rest = [h for h in valid if h["t"] not in AI_CHAIN]
    tot = sum(h["w"] for h in valid) or 1.0

    def wavg(group, fld):
        pairs = [(h["w"], h[fld]) for h in group if h.get(fld) is not None]
        ws = sum(w for w, _ in pairs)
        return _f(sum(w * v for w, v in pairs) / ws, 2) if ws else None

    names = [{"t": h["t"], "group": AI_CHAIN[h["t"]], "w": _f(h["w"], 2), "d1": h.get("chg"), "d21": h.get("r1m"),
              "dd": h.get("hi52"), "held": True} for h in ai]
    held = {h["t"] for h in valid}
    for t in AI_BELLWETHERS:
        if t in held:
            continue
        last = last_of(t)
        hist = _hist(styles, t, session, last)
        if last is None or len(hist) < 22:
            continue
        r = _ret_windows(last, hist)
        names.append({"t": t, "group": AI_CHAIN.get(t, ""), "w": 0, "d1": r["d1"], "d21": r["d21"],
                      "dd": _f(min(0.0, _pct(last, max(float(hist.max()), last))), 2), "held": False})
    out["ai"] = {"weight": _f(sum(h["w"] for h in ai) / tot * 100, 1), "n": len(ai), "n_rest": len(rest),
                 **{f"ai_{k}": wavg(ai, HOLD_KEY[k]) for k, _ in WINDOWS},
                 **{f"rest_{k}": wavg(rest, HOLD_KEY[k]) for k, _ in WINDOWS},
                 "names": sorted(names, key=lambda x: x["d21"] if x["d21"] is not None else 0)}
    return out


def rotation_commentary(rot, rb_date):
    """按数字判断风格轮动状态，并生成解读。返回 {regime, disp_label, text, watch}"""
    empty = {"regime": "—", "disp_label": "—", "text": "风格数据暂不可用。", "watch": None}
    if not rot or not rot.get("styles"):
        return empty
    st = {s["t"]: s for s in rot["styles"]}
    spmo, spy, rsp, splv, sphb, vtv, vug = (st.get(k) for k in ("SPMO", "SPY", "RSP", "SPLV", "SPHB", "VTV", "VUG"))
    if not (spmo and spy and spmo.get("d21") is not None and spy.get("d21") is not None):
        return empty
    rev, disp, ai = rot.get("reversal") or {}, rot.get("dispersion") or {}, rot.get("ai") or {}
    rho21 = (rev.get("d21") or {}).get("rho")

    def diff(a, b, k="d21"):
        return None if (not a or not b or a.get(k) is None or b.get(k) is None) else a[k] - b[k]

    mom_rel = diff(spmo, spy)
    if mom_rel <= -3 and rho21 is not None and rho21 <= -0.3:
        regime, verdict = "动量反转", "资金正从高动量、高贝塔流向等权、低波和价值，动量因子处于反转期。"
    elif mom_rel <= -3:
        regime, verdict = "动量落后", "动量明显落后于大盘，但持仓内部还没有出现系统性的反转。"
    elif mom_rel >= 3 and (rho21 is None or rho21 >= 0):
        regime, verdict = "动量延续", "动量仍在领跑，轮动尚未发生。"
    else:
        regime, verdict = "无明显轮动", "各风格差距不大，没有明显的轮动。"
    pr = disp.get("pct_rank")
    disp_label = "—" if pr is None else "极高" if pr >= 90 else "偏高" if pr >= 70 else "正常" if pr >= 30 else "偏低"

    parts = [f"过去 21 个交易日，SPMO {'跑赢' if mom_rel >= 0 else '跑输'} SPY {abs(mom_rel):.1f} pp"]
    extras = [("等权 RSP 相对 SPY", diff(rsp, spy)), ("低波−高贝塔价差", diff(splv, sphb)), ("价值−成长价差", diff(vtv, vug))]
    parts.append("，" + "，".join(f"{lbl} {v:+.1f} pp" for lbl, v in extras if v is not None) + "，" + verdict)
    ranked = sorted((s for s in rot["styles"] if s.get("d21") is not None and s["t"] != "SPY"), key=lambda s: s["d21"], reverse=True)
    if len(ranked) >= 4:
        parts.append(f"21 日最强的风格：{'、'.join(f'{s['name']} {s['d21']:+.1f}%' for s in ranked[:2])}；"
                     f"最弱：{'、'.join(f'{s['name']} {s['d21']:+.1f}%' for s in ranked[:-3:-1])}。")
    if spmo.get("dd") is not None and spy.get("dd") is not None:
        parts.append(f"SPMO 距 {spmo['hi_date'][5:].replace('-', '/')} 高点 {spmo['dd']:+.1f}%，SPY 距 {spy['hi_date'][5:].replace('-', '/')} 高点 {spy['dd']:+.1f}%。")
    r21 = rev.get("d21") or {}
    if r21.get("rho") is not None:
        tail = ("，过去的赢家正是现在的输家。" if r21["rho"] <= -0.3 else "，强弱排序大体延续。" if r21["rho"] >= 0.2 else "，没有明显的方向。")
        parts.append(f"持仓的 12−1 月动量与近 21 日收益的秩相关 {r21['rho']:+.2f}（{r21['n']} 只），"
                     f"高动量三分之一平均 {r21['top']:+.1f}%，低动量三分之一 {r21['bottom']:+.1f}%{tail}")
    if ai.get("ai_d1") is not None and ai.get("rest_d1") is not None:
        s = f"AI 数据中心链占持仓权重 {ai['weight']:.0f}%（{ai['n']} 只），今日 {ai['ai_d1']:+.1f}%，其余持仓 {ai['rest_d1']:+.1f}%"
        if ai.get("ai_d21") is not None and ai.get("rest_d21") is not None:
            s += f"；21 日 {ai['ai_d21']:+.1f}% 对 {ai['rest_d21']:+.1f}%"
            s += "，组合的落后几乎全部来自这条链。" if ai["ai_d21"] - ai["rest_d21"] <= -10 else "。"
        else:
            s += "。"
        parts.append(s)
    if disp.get("today") is not None:
        s = f"今日持仓收益离散度 {disp['today']:.1f}%，一年均值 {disp['avg_1y']:.1f}%，处于一年第 {pr:.0f} 百分位"
        if disp.get("sec_today") is not None:
            s += f"；板块 ETF 最大最小差 {disp['sec_today']:.1f} pp（均值 {disp['sec_avg_1y']:.1f}）"
        s += "，分化极端，个股和板块的选择比大盘方向更重要。" if pr >= 90 else "。"
        parts.append(s)
    watch = None
    if regime in ("动量反转", "动量落后"):
        watch = {"when": "结构", "sev": "watch" if regime == "动量反转" else "info",
                 "text": f"风格轮动：{regime}，SPMO 21 日相对 SPY {mom_rel:+.1f} pp；名单要到 {rb_date.month} 月 {rb_date.day} 日再平衡才会换血",
                 "ts": rb_date.isoformat()}
    return {"regime": regime, "disp_label": disp_label, "text": "".join(parts), "watch": watch}


# ---------- 超额收益归因（Brinson-Fachler） ----------
def brinson(snap, rot):
    """把 SPMO 相对 S&P 500 的超额收益拆成"板块配置"和"选股"两部分。

    组合：当前持仓名单，按权重算每个板块的权重 wp 和板块内收益 Rp（区间收益取自持仓快照）。
    基准：S&P 500 的板块权重 wb 用 SPY 的板块权重，板块收益 Rb 用 11 只 SPDR 板块 ETF。
    配置效应 = (wp − wb) × (Rb − 基准总收益)；选股效应 = wb × (Rp − Rb)；交互效应 = (wp − wb) × (Rp − Rb)。
    三者相加正好等于 组合收益 − 基准收益。这是用当前权重近似的归因，不含区间内的调仓和权重漂移。"""
    hs = [h for h in snap.get("holdings", []) if h.get("px") is not None]
    spx = {k: v for k, v in (snap.get("spx_sectors") or {}).items() if v}
    sec_ret = (rot or {}).get("sectors") or {}
    styles = {s["t"]: s for s in (rot or {}).get("styles", [])}
    if not hs or not spx or not sec_ret:
        return {}
    tot_w, tot_b = sum(h["w"] for h in hs), sum(spx.values())
    out = {}
    for k, _ in WINDOWS:
        key = HOLD_KEY[k]
        bench = {c: v / tot_b for c, v in spx.items()}
        rb_sec = {c: sec_ret[c][k] for c in bench if c in sec_ret and sec_ret[c].get(k) is not None}
        if not rb_sec:
            continue
        cover = sum(bench[c] for c in rb_sec)
        rb_tot = sum(bench[c] * rb_sec[c] for c in rb_sec) / cover
        rows, sums = [], {"alloc": 0.0, "sel": 0.0, "inter": 0.0}
        rp_tot = 0.0
        for c in sorted(set(bench) | {h["s"] for h in hs}):
            grp = [h for h in hs if h["s"] == c]
            wp = sum(h["w"] for h in grp) / tot_w
            have = [h for h in grp if h.get(key) is not None]
            rp = (sum(h["w"] * h[key] for h in have) / sum(h["w"] for h in have)) if have else None
            wb = bench.get(c, 0.0) if c in rb_sec else 0.0
            rb = rb_sec.get(c, rb_tot)
            rp_eff = rp if rp is not None else rb
            alloc, sel, inter = (wp - wb) * (rb - rb_tot), wb * (rp_eff - rb), (wp - wb) * (rp_eff - rb)
            rp_tot += wp * rp_eff
            for name, v in (("alloc", alloc), ("sel", sel), ("inter", inter)):
                sums[name] += v
            if wp > 0 or wb > 0:
                rows.append({"k": c, "wp": _f(wp * 100, 1), "wb": _f(wb * 100, 1), "rp": _f(rp, 2), "rb": _f(rb, 2),
                             "alloc": _f(alloc, 2), "sel": _f(sel, 2), "inter": _f(inter, 2)})
        rows.sort(key=lambda r: -abs((r["alloc"] or 0) + (r["sel"] or 0) + (r["inter"] or 0)))
        out[k] = {"rp": _f(rp_tot, 2), "rb": _f(rb_tot, 2), "excess": _f(rp_tot - rb_tot, 2),
                  "alloc": _f(sums["alloc"], 2), "sel": _f(sums["sel"], 2), "inter": _f(sums["inter"], 2),
                  "spmo": (styles.get("SPMO") or {}).get(k), "spy": (styles.get("SPY") or {}).get(k), "rows": rows}
    return out


# ---------- 组装 ----------
def enrich(snap, daily, market, news, earnings, styles=None):
    """把市场概览、新闻、财报、组合指标、风格轮动和解读补进快照"""
    hs = snap["holdings"]
    valid = [h for h in hs if h.get("px") is not None]
    today = datetime.now(ET_TZ).date()
    rb = next_rebalance(today)
    days_to_rb = (rb - today).days
    stats = portfolio_stats(daily, valid) if daily is not None else {}
    snap["market_overview"] = market or {}
    snap["news"] = news or []
    snap["portfolio"] = stats
    snap["earnings"] = {t: d for t, d in (earnings or {}).items() if d}
    snap["commentary"] = {
        "market": market_commentary(market, snap.get("etf"), hs),
        "portfolio": portfolio_commentary(stats, valid, snap.get("spx_sectors"), days_to_rb),
        "watch": watchpoints(earnings, hs, market, stats, today, days_to_rb, rb),
    }
    try:                                   # 风格轮动算不出来时只影响这一块，不影响整页
        rot = rotation_stats(snap, daily, styles, market)
    except Exception as exc:
        rot = {"error": str(exc)}
    rc = rotation_commentary(rot, rb)
    rot.update(regime=rc["regime"], disp_label=rc["disp_label"])
    snap["rotation"] = rot
    snap["commentary"]["rotation"] = rc["text"]
    if rc["watch"]:
        snap["commentary"]["watch"].append(rc["watch"])
    try:
        snap["attribution"] = brinson(snap, rot)
    except Exception as exc:
        snap["attribution"] = {"error": str(exc)}
    # 英文版解读：页面切到 English 时使用
    try:
        rce = commentary_en.rotation(rot, rb, rc["regime"])
        watch_en = commentary_en.watch(None, hs, today, days_to_rb, rb, stats, market, earnings)
        if rce["watch"]:
            watch_en.append(rce["watch"])
        snap["commentary_en"] = {
            "market": commentary_en.market(market, snap.get("etf"), hs),
            "portfolio": commentary_en.portfolio(stats, valid, snap.get("spx_sectors"), days_to_rb, _active_weights),
            "watch": watch_en, "rotation": rce["text"],
        }
    except Exception as exc:
        snap["commentary_en"] = {"error": str(exc)}
    return snap
