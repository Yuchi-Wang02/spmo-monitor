"""
momentum_unwind.py —— 2026 年秋天的动量退潮：发生了什么，损失来自哪里。

1. 6 月以来 SPMO、MTUM、SPY、等权 RSP、半导体 SMH 的走势（起点 = 100）。
2. 9 月 18 日再平衡之后（持仓名单从那天起不变），"AI 数据中心链"与其余持仓的买入持有收益。
3. 每天的动量反转统计量：持仓 12−1 月风险调整动量与过去 21 日收益的秩相关（与监控页同一口径）。
"""
import json
import math
import os
import sys

import numpy as np
import pandas as pd

from common import BLUE, GREEN, GREY, HERE, INK2, ORANGE, RED, ROOT, closes, holdings, plt, save

sys.path.insert(0, ROOT)
from analysis import AI_CHAIN  # noqa: E402

REBAL = "2026-09-18"


def idx100(s, start):
    s = s.loc[start:].dropna()
    return s / s.iloc[0] * 100


def main():
    out = {}
    etfs = closes(["SPMO", "MTUM", "SPY", "RSP", "SMH"], start="2025-06-01")
    # ---- 1. ETF 走势 ----
    peak = etfs["SPMO"].loc["2026-01-01":].idxmax()
    trough = etfs["SPMO"].loc[peak:].idxmin()
    last = etfs.index[-1]
    out["spmo_peak"] = str(peak.date())
    out["spmo_trough"] = str(trough.date())
    out["last"] = str(last.date())
    for t in etfs:
        s = etfs[t]
        out[t] = {"peak_to_trough": round((s.loc[trough] / s.loc[peak] - 1) * 100, 1),
                  "peak_to_now": round((s.iloc[-1] / s.loc[peak] - 1) * 100, 1),
                  "trough_to_now": round((s.iloc[-1] / s.loc[trough] - 1) * 100, 1)}
    fig, ax = plt.subplots(figsize=(11, 4.6))
    style = {"SPMO": (BLUE, 2.4), "MTUM": (ORANGE, 1.6), "SMH": (RED, 1.2), "SPY": (INK2, 1.6), "RSP": (GREEN, 1.6)}
    ends = []
    for t, (c, lw) in style.items():
        s = idx100(etfs[t], "2026-06-01")
        ax.plot(s.index, s.values, color=c, lw=lw, label=t)
        ends.append([s.iloc[-1], t, c, s.index[-1]])
    ends.sort()                                             # 末端标签：相距太近时上下错开
    for i in range(1, len(ends)):
        ends[i].append(max(ends[i][0], ends[i - 1][-1] + 2.6) if len(ends[i - 1]) > 4 else max(ends[i][0], ends[i - 1][0] + 2.6))
    ends[0].append(ends[0][0])
    for v, t, c, d, y in ends:
        ax.text(d, y, f"  {t} {v:.0f}", color=c, va="center", fontsize=9)
    for d, lbl in ((peak, f"SPMO peak {peak:%b %d}"), (pd.Timestamp(REBAL), "Sep 18 rebalance"), (trough, f"SPMO trough {trough:%b %d}")):
        ax.axvline(d, color="#c7c7cc", lw=1, ls="--")
        ax.text(d, ax.get_ylim()[1], " " + lbl, fontsize=8.5, color=INK2, va="top")
    ax.set_title("Momentum's autumn unwind (indexed, Jun 1 2026 = 100)")
    ax.legend(loc="lower left", ncol=5, fontsize=9)
    save(fig, "unwind_paths.png")

    # ---- 2. AI 链 vs 其余持仓（再平衡后名单不变）----
    w, meta = holdings()
    tick = list(w)
    px = closes(tick, start="2025-06-01")
    px = px[[t for t in tick if t in px and px[t].notna().sum() > 300]]
    since = px.loc[REBAL:]
    rets = since.iloc[-1] / since.iloc[0] - 1
    ai = [t for t in since if t in AI_CHAIN]
    rest = [t for t in since if t not in AI_CHAIN]

    def basket(names):
        ww = pd.Series({t: w[t] for t in names})
        val = (since[names] / since[names].iloc[0]).mul(ww / ww.sum(), axis=1).sum(axis=1)
        return val * 100

    b_ai, b_rest, b_all = basket(ai), basket(rest), basket(list(since.columns))
    tot = sum(w[t] for t in since.columns)
    contrib_ai = sum(w[t] * rets[t] for t in ai) / tot * 100
    contrib_rest = sum(w[t] * rets[t] for t in rest) / tot * 100
    out["since_rebalance"] = {"ai_weight_pct": round(sum(w[t] for t in ai) / tot * 100, 1), "n_ai": len(ai), "n_rest": len(rest),
                              "ai_return": round(b_ai.iloc[-1] - 100, 1), "rest_return": round(b_rest.iloc[-1] - 100, 1),
                              "basket_return": round(b_all.iloc[-1] - 100, 1),
                              "ai_contribution_pp": round(contrib_ai, 1), "rest_contribution_pp": round(contrib_rest, 1),
                              "ai_trough": round(b_ai.min() - 100, 1), "rest_at_ai_trough": round(b_rest.loc[b_ai.idxmin()] - 100, 1),
                              "ai_trough_date": str(b_ai.idxmin().date()),
                              "worst5": [(t, round(rets[t] * 100, 1), AI_CHAIN.get(t, "")) for t in rets.sort_values().index[:5]],
                              "best5": [(t, round(rets[t] * 100, 1), AI_CHAIN.get(t, "")) for t in rets.sort_values().index[-5:][::-1]]}
    fig, ax = plt.subplots(figsize=(11, 4.4))
    ax.plot(b_ai.index, b_ai.values, color=ORANGE, lw=2.2, label=f"AI data-center chain ({len(ai)} stocks, {out['since_rebalance']['ai_weight_pct']:.0f}% of weight)")
    ax.plot(b_rest.index, b_rest.values, color=GREY, lw=2, label=f"Rest of the holdings ({len(rest)} stocks)")
    ax.plot(b_all.index, b_all.values, color=BLUE, lw=1.4, ls="--", label="All holdings (weight-weighted)")
    ax.axhline(100, color="#c7c7cc", lw=1)
    ax.set_title("Since the Sep 18 rebalance: AI chain vs everything else (buy-and-hold, start = 100)")
    ax.legend(loc="lower left", fontsize=9)
    save(fig, "unwind_ai_vs_rest.png")

    # ---- 3. 每日秩相关（12−1 月动量 vs 过去 21 日收益）----
    r = px.pct_change()
    vol = r.rolling(252).std() * math.sqrt(252)
    mom = (px.shift(21) / px.shift(252) - 1) / vol.shift(21)
    ret21 = px / px.shift(21) - 1
    rho = {}
    for d in px.loc["2026-03-01":].index:
        a, b = mom.loc[d], ret21.loc[d]
        ok = a.notna() & b.notna()
        if ok.sum() >= 30:
            rho[d] = a[ok].rank().corr(b[ok].rank())
    rho = pd.Series(rho)
    out["rho21"] = {"min": round(rho.min(), 2), "min_date": str(rho.idxmin().date()), "last": round(rho.iloc[-1], 2),
                    "days_below_-0.3": int((rho <= -0.3).sum()), "days": len(rho)}
    fig, ax = plt.subplots(figsize=(11, 3.8))
    ax.fill_between(rho.index, rho.values, 0, where=rho.values < 0, color=ORANGE, alpha=0.25, lw=0)
    ax.fill_between(rho.index, rho.values, 0, where=rho.values >= 0, color=BLUE, alpha=0.18, lw=0)
    ax.plot(rho.index, rho.values, color=INK2, lw=1.2)
    ax.axvspan(rho.index[0], pd.Timestamp(REBAL), color="#f2f2f7", zorder=0)
    ax.text(rho.index[0], 0.92, "  before Sep 18: today's list applied backwards (look-ahead)", color=INK2, fontsize=8.5, va="top")
    ax.axhline(-0.3, color=ORANGE, ls="--", lw=1)
    ax.text(rho.index[0], -0.33, " reversal threshold (−0.3)", color=ORANGE, fontsize=9, va="top")
    ax.set_ylim(-1, 1)
    ax.set_title("Did yesterday's winners become today's losers? Rank corr. of 12−1m momentum vs last 21-day return")
    save(fig, "unwind_rank_corr.png")

    print(json.dumps(out, indent=1))
    json.dump(out, open(os.path.join(HERE, "momentum_unwind.json"), "w"), indent=1)


if __name__ == "__main__":
    main()
