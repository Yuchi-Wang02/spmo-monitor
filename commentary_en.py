"""
commentary_en.py —— 英文版的市场解读、组合解读、看点和轮动解读。

逻辑与 analysis.py 里的中文版一一对应，只是句子换成英文，供页面切到 English 时使用。
同样是按数字套固定句式，不调用 AI。
"""
from datetime import date

SECTOR_EN = {"IT": "Tech", "FIN": "Financials", "IND": "Industrials", "CD": "Cons. Discretionary",
             "COM": "Communication", "HC": "Health Care", "CS": "Cons. Staples", "UT": "Utilities",
             "EN": "Energy", "MAT": "Materials", "RE": "Real Estate", "OTH": "Other"}
STYLE_EN = {"SPMO": "SPMO momentum", "MTUM": "MTUM momentum", "SPY": "S&P 500", "RSP": "S&P equal-weight",
            "QQQ": "Nasdaq 100", "DIA": "Dow", "IWM": "Russell 2000", "VTV": "Value", "VUG": "Growth",
            "SPLV": "Low volatility", "SPHB": "High beta", "SMH": "Semiconductors", "IGV": "Software"}
REGIME_EN = {"动量反转": "Momentum reversal", "动量落后": "Momentum lagging",
             "动量延续": "Momentum continuing", "无明显轮动": "No clear rotation", "—": "—"}
WEEKDAY_EN = "Mon Tue Wed Thu Fri Sat Sun".split()


def _ud(v):
    return "up" if v > 0 else "down"


def _ord(n):
    """1 → 1st, 22 → 22nd, 13 → 13th"""
    n = int(round(n))
    suf = "th" if 10 <= n % 100 <= 20 else {1: "st", 2: "nd", 3: "rd"}.get(n % 10, "th")
    return f"{n}{suf}"


def _md(d):
    return f"{d.month:02d}-{d.day:02d} {WEEKDAY_EN[d.weekday()]}"


def market(market, etf, hs):
    if not market or not market.get("indices"):
        return "Market data is not available yet."
    idx = {i["sym"]: i for i in market["indices"]}
    g, n, r, v, y = (idx.get(k) for k in ("^GSPC", "^NDX", "^RUT", "^VIX", "^TNX"))
    parts = []
    if g and n:
        s = f"The S&P 500 is {_ud(g['chg'])} {abs(g['chg']):.2f}% and the Nasdaq 100 {_ud(n['chg'])} {abs(n['chg']):.2f}%"
        if r:
            s += f", with the Russell 2000 {_ud(r['chg'])} {abs(r['chg']):.2f}%"
        if g["chg"] * n["chg"] > 0 and abs(n["chg"]) > abs(g["chg"]) * 1.5:
            s += "; large-cap tech is swinging much harder than the broad market"
        parts.append(s + ". ")
    if v:
        level = ("low, sentiment is calm" if v["last"] < 15 else "in a moderate range" if v["last"] < 20
                 else "elevated, investors are hedging" if v["last"] < 30 else "in panic territory")
        parts.append(f"The VIX is {v['last']:.1f} ({v['chg']:+.1f} pts), {level}. ")
    if y:
        parts.append(f"The 10-year Treasury yield is {y['last']:.2f}% ({y['chg']:+.0f} bp). ")
    secs = market.get("sectors") or {}
    if secs:
        order = sorted(secs.items(), key=lambda kv: kv[1], reverse=True)
        up = " and ".join(f"{SECTOR_EN.get(k, k)} {val:+.1f}%" for k, val in order[:2])
        dn = " and ".join(f"{SECTOR_EN.get(k, k)} {val:+.1f}%" for k, val in order[-2:])
        parts.append(f"By sector, {up} lead, while {dn} trail. ")
    live = [h for h in hs if h.get("px") is not None and h.get("chg") is not None]
    if etf and etf.get("chg") is not None and live:
        rel = etf["chg"] - (etf.get("spy") or 0)
        contrib = sorted(((h["t"], h["w"] * h["chg"]) for h in live), key=lambda x: x[1])
        neg = " and ".join(f"{t} ({c:+.0f} bp)" for t, c in contrib[:2] if c < 0)
        pos = " and ".join(f"{t} ({c:+.0f} bp)" for t, c in contrib[-2:][::-1] if c > 0)
        s = f"SPMO is {_ud(etf['chg'])} {abs(etf['chg']):.2f}%, {'beating' if rel >= 0 else 'trailing'} SPY by {abs(rel):.2f} pp"
        if neg:
            s += f". The biggest drags are {neg}"
        if pos:
            s += f", while {pos} {'helps' if ' and ' not in pos else 'help'} the most"
        parts.append(s + ". ")
        tot = sum(h["w"] for h in live) or 1.0
        it_w = sum(h["w"] for h in live if h["s"] == "IT") / tot * 100
        if "IT" in secs:
            parts.append(f"About {it_w:.0f}% of the fund sits in tech, which is {secs['IT']:+.1f}% today, so tech explains most of SPMO's gap to the market.")
    return "".join(parts).strip()


def portfolio(stats, hs, spy_sectors, days_to_rb, active_weights):
    if not stats:
        return "Not enough history yet to compute portfolio statistics."
    s = stats
    conc = "concentrated" if s["top10"] > 45 else "moderately concentrated" if s["top10"] > 30 else "fairly diversified"
    parts = [f"The fund holds {s['n']} stocks; the top ten are {s['top10']:.0f}% of assets and the effective number of holdings is about {s['eff_n']:.0f}, so it is {conc}. "]
    act = active_weights(hs, spy_sectors)
    if act:
        (k1, v1), (k2, v2) = act[0], act[-1]
        parts.append(f"The biggest overweight is {SECTOR_EN.get(k1, k1)} ({v1:+.0f} pp) and the biggest underweight is "
                     f"{SECTOR_EN.get(k2, k2)} ({v2:+.0f} pp): that is the bet momentum is making right now. ")
    parts.append(f"Over the last {s['days']} trading days: beta {s['beta']:.2f}, correlation with SPY {s['corr']:.2f}, tracking error {s['te']:.1f}%. "
                 f"SPMO returned {s['ret_e']:+.1f}% against {s['ret_s']:+.1f}% for SPY ({s['ret_e'] - s['ret_s']:+.1f} pp). ")
    if s.get("up_cap") is not None and s.get("dn_cap") is not None:
        style = ("it amplifies rallies more than it suffers in sell-offs" if s["up_cap"] > s["dn_cap"]
                 else "it falls further on down days, so watch the drawdowns")
        parts.append(f"Annualised volatility is {s['vol_e']:.1f}% (SPY {s['vol_s']:.1f}%) and the maximum drawdown {s['mdd']:.1f}%; "
                     f"upside capture {s['up_cap']:.0f}% vs downside capture {s['dn_cap']:.0f}%: {style}. ")
    live = [h for h in hs if h.get("px") is not None]
    a50 = [h["a50"] for h in live if h.get("a50") is not None]
    near = [h["hi52"] >= -5 for h in live if h.get("hi52") is not None]
    weak = sorted((h for h in live if h.get("mom") is not None), key=lambda h: h["mom"])[:3]
    if a50 and near:
        parts.append(f"Momentum health: {sum(a50) / len(a50) * 100:.0f}% of holdings are above their 50-day average and "
                     f"{sum(near) / len(near) * 100:.0f}% are within 5% of a 52-week high"
                     + (f"; the weakest z-scores, {', '.join(h['t'] for h in weak)}, may be dropped at the rebalance in {days_to_rb} days." if weak else "."))
    return "".join(parts).strip()


def watch(items_zh, hs, today, days_to_rb, rb_date, stats, market, earnings):
    """看点的英文版：按同样的规则重新生成"""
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
    upcoming.sort(key=lambda x: (x[0], -x[1]["w"]))
    for dd, h in upcoming[:8]:
        when = "Today" if dd == today else "Tomorrow" if (dd - today).days == 1 else _md(dd)
        items.append({"when": when, "sev": "watch" if h["w"] >= 1.5 else "info",
                      "text": f"{h['t']} earnings ({h['n']}, weight {h['w']:.1f}%)", "ts": dd.isoformat()})
    weak = sorted((h for h in live.values() if h.get("mom") is not None), key=lambda h: h["mom"])[:3]
    items.append({"when": _md(rb_date), "sev": "info",
                  "text": f"Semi-annual rebalance takes effect (in {days_to_rb} days)" + (f"; weakest momentum now: {', '.join(h['t'] for h in weak)}" if weak else ""),
                  "ts": rb_date.isoformat()})
    idx = {i["sym"]: i for i in (market or {}).get("indices", [])}
    v = idx.get("^VIX")
    if v and v["last"] >= 20:
        items.append({"when": "Now", "sev": "alert" if v["last"] >= 30 else "watch",
                      "text": f"VIX at {v['last']:.1f}: volatility is rising, and momentum drawdowns tend to be deeper in high-volatility regimes", "ts": today.isoformat()})
    contribs = sorted((abs(h["w"] * h["chg"]) for h in live.values() if h.get("chg") is not None), reverse=True)
    tot = sum(contribs) or 1.0
    top10 = sum(contribs[:10]) / tot * 100
    if top10 >= 60:
        items.append({"when": "Today", "sev": "info", "text": f"The top ten contributors explain {top10:.0f}% of today's move: a few large positions are driving it", "ts": today.isoformat()})
    near = [h for h in live.values() if h.get("hi52") is not None and h["hi52"] >= -5]
    if live:
        share = len(near) / len(live) * 100
        items.append({"when": "Today", "sev": "info" if share >= 30 else "watch",
                      "text": f"{len(near)} holdings ({share:.0f}%) are within 5% of a 52-week high: momentum breadth is {'healthy' if share >= 30 else 'thin'}", "ts": today.isoformat()})
    if stats and stats.get("top10", 0) > 45:
        items.append({"when": "Structure", "sev": "info", "text": f"The top ten weights add up to {stats['top10']:.0f}%, so a single earnings report can move the ETF", "ts": today.isoformat()})
    return items


def rotation(rot, rb_date, regime_zh):
    """轮动解读英文版。regime_zh 是中文判定（动量反转等），这里只换说法，不重新判定。"""
    if not rot or not rot.get("styles"):
        return {"text": "Style data is not available yet.", "watch": None}
    st = {s["t"]: s for s in rot["styles"]}
    spmo, spy, rsp, splv, sphb, vtv, vug = (st.get(k) for k in ("SPMO", "SPY", "RSP", "SPLV", "SPHB", "VTV", "VUG"))
    if not (spmo and spy and spmo.get("d21") is not None and spy.get("d21") is not None):
        return {"text": "Style data is not available yet.", "watch": None}
    rev, disp, ai = rot.get("reversal") or {}, rot.get("dispersion") or {}, rot.get("ai") or {}

    def diff(a, b, k="d21"):
        return None if (not a or not b or a.get(k) is None or b.get(k) is None) else a[k] - b[k]

    mom_rel = diff(spmo, spy)
    verdict = {"动量反转": "Money is moving out of high-momentum, high-beta names into equal-weight, low-volatility and value: the momentum factor is reversing.",
               "动量落后": "Momentum is clearly trailing the market, but there is no systematic reversal inside the holdings yet.",
               "动量延续": "Momentum is still leading; no rotation has started.",
               "无明显轮动": "Styles are close together; there is no clear rotation."}.get(regime_zh, "")
    extras = [("equal-weight RSP vs SPY", diff(rsp, spy)), ("low-vol minus high-beta", diff(splv, sphb)), ("value minus growth", diff(vtv, vug))]
    parts = [f"Over the last 21 trading days SPMO {'beat' if mom_rel >= 0 else 'trailed'} SPY by {abs(mom_rel):.1f} pp; "
             + ", ".join(f"{lbl} {v:+.1f} pp" for lbl, v in extras if v is not None) + ". " + verdict + " "]
    ranked = sorted((s for s in rot["styles"] if s.get("d21") is not None and s["t"] != "SPY"), key=lambda s: s["d21"], reverse=True)
    if len(ranked) >= 4:
        parts.append("Strongest styles over 21 days: " + ", ".join(f"{STYLE_EN.get(s['t'], s['t'])} {s['d21']:+.1f}%" for s in ranked[:2])
                     + "; weakest: " + ", ".join(f"{STYLE_EN.get(s['t'], s['t'])} {s['d21']:+.1f}%" for s in ranked[:-3:-1]) + ". ")
    if spmo.get("dd") is not None and spy.get("dd") is not None:
        parts.append(f"SPMO is {spmo['dd']:+.1f}% from its {spmo['hi_date'][5:].replace('-', '/')} high; SPY is {spy['dd']:+.1f}% from its {spy['hi_date'][5:].replace('-', '/')} high. ")
    r21 = rev.get("d21") or {}
    if r21.get("rho") is not None:
        tail = (" Yesterday's winners are today's losers." if r21["rho"] <= -0.3 else " The ranking is broadly holding." if r21["rho"] >= 0.2 else " There is no clear direction.")
        parts.append(f"Across {r21['n']} holdings, the rank correlation between 12-1 month momentum and the last 21 days' return is {r21['rho']:+.2f}; "
                     f"the top momentum third averaged {r21['top']:+.1f}% and the bottom third {r21['bottom']:+.1f}%.{tail} ")
    if ai.get("ai_d1") is not None and ai.get("rest_d1") is not None:
        s = f"The AI data-center chain is {ai['weight']:.0f}% of the fund ({ai['n']} stocks): {ai['ai_d1']:+.1f}% today vs {ai['rest_d1']:+.1f}% for the rest"
        if ai.get("ai_d21") is not None and ai.get("rest_d21") is not None:
            s += f"; {ai['ai_d21']:+.1f}% vs {ai['rest_d21']:+.1f}% over 21 days"
            s += ", so nearly all of the fund's lag comes from this one chain. " if ai["ai_d21"] - ai["rest_d21"] <= -10 else ". "
        else:
            s += ". "
        parts.append(s)
    pr = disp.get("pct_rank")
    if disp.get("today") is not None:
        s = f"Today's cross-sectional dispersion is {disp['today']:.1f}% against a one-year average of {disp['avg_1y']:.1f}% ({_ord(pr)} percentile)"
        if disp.get("sec_today") is not None:
            s += f"; the sector-ETF range is {disp['sec_today']:.1f} pp (average {disp['sec_avg_1y']:.1f})"
        s += ". Dispersion is extreme, so stock and sector selection matter more than market direction." if pr >= 90 else "."
        parts.append(s)
    watch_item = None
    if regime_zh in ("动量反转", "动量落后"):
        watch_item = {"when": "Structure", "sev": "watch" if regime_zh == "动量反转" else "info",
                      "text": f"Style rotation: {REGIME_EN[regime_zh].lower()}, SPMO {mom_rel:+.1f} pp vs SPY over 21 days; the holdings list does not change until the {rb_date.strftime('%b')} {rb_date.day} rebalance",
                      "ts": rb_date.isoformat()}
    return {"text": "".join(parts).strip(), "watch": watch_item}
