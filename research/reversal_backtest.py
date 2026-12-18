"""
reversal_backtest.py —— "动量落后"信号有没有预测力？

监控页把 SPMO 21 日跑输 SPY 3 个百分点以上视为动量落后（再加持仓秩相关 ≤ −0.3 才算"反转"）。
这里检验 ETF 层面的那一半：信号出现之后，SPMO 接下来 21 / 63 个交易日是继续跑输，还是反弹？

做法（事件研究）：
- 每天计算 SPMO 与 SPY 的 21 日收益差 gap。
- gap 首次跌破 −3 pp 记为一个事件；之后 21 个交易日内不重复计（避免同一段行情被数很多次）。
- 看事件后 21 / 63 个交易日的相对收益（SPMO − SPY），与"任意一天"的无条件分布比较。
- 同样检验反方向：gap 首次超过 +3 pp（"动量领先"）。
秩相关那一半需要历史持仓名单，这里拿不到，所以不检验。
"""
import json
import os

import numpy as np
import pandas as pd

from common import BLUE, GREY, INK2, ORANGE, closes, plt, save, HERE

TH, H1, H2, COOL = 3.0, 21, 63, 21


def events(gap, cond):
    out, last = [], -10**9
    for i, (d, g) in enumerate(gap.items()):
        if cond(g) and i - last > COOL:
            out.append(i)
            last = i
        elif cond(g):
            last = i            # 仍在同一段行情里：把冷却期往后推
    return out


def fwd(rel_px, idx, h):
    return [(rel_px.iloc[i + h] / rel_px.iloc[i] - 1) * 100 for i in idx if i + h < len(rel_px)]


def summary(x):
    x = np.array(x)
    if len(x) == 0:
        return {"n": 0}
    se = x.std(ddof=1) / np.sqrt(len(x)) if len(x) > 1 else np.nan
    return {"n": int(len(x)), "mean": round(float(x.mean()), 2), "median": round(float(np.median(x)), 2),
            "share_negative": round(float((x < 0).mean() * 100), 0), "t": round(float(x.mean() / se), 2) if se and se > 0 else None}


def main():
    px = closes(["SPMO", "SPY"], start="2015-10-01").dropna()
    spmo, spy = px["SPMO"], px["SPY"]
    gap = ((spmo / spmo.shift(H1) - 1) - (spy / spy.shift(H1) - 1)).dropna() * 100
    rel = (spmo / spy).loc[gap.index]                       # 相对价格：涨 = SPMO 跑赢
    lag = events(gap, lambda g: g <= -TH)
    lead = events(gap, lambda g: g >= TH)
    allidx = list(range(len(rel)))
    res = {"period": f"{gap.index[0].date()} → {gap.index[-1].date()}", "days": len(gap)}
    for name, idx in (("lagging", lag), ("leading", lead), ("all_days", allidx)):
        res[name] = {f"fwd{h}": summary(fwd(rel, idx, h)) for h in (H1, H2)}
    res["lagging_dates"] = [str(gap.index[i].date()) for i in lag]
    res["latest_gap"] = round(float(gap.iloc[-1]), 2)
    print(json.dumps(res, indent=1, ensure_ascii=False))
    json.dump(res, open(os.path.join(HERE, "reversal_backtest.json"), "w"), indent=1)

    # 图 1：21 日收益差与事件
    fig, ax = plt.subplots(figsize=(11, 4.2))
    ax.plot(gap.index, gap.values, color=GREY, lw=0.9)
    ax.axhline(-TH, color=ORANGE, ls="--", lw=1)
    ax.axhline(TH, color=BLUE, ls="--", lw=1)
    ax.scatter(gap.index[lag], gap.iloc[lag], color=ORANGE, s=22, zorder=3, label=f"Lagging signal (gap ≤ −{TH:.0f} pp), n = {len(lag)}")
    ax.scatter(gap.index[lead], gap.iloc[lead], color=BLUE, s=22, zorder=3, label=f"Leading signal (gap ≥ +{TH:.0f} pp), n = {len(lead)}")
    ax.set_title("SPMO minus SPY, 21-day return gap (pp)")
    ax.legend(loc="lower left", fontsize=9)
    save(fig, "reversal_gap_events.png")

    # 图 2：事件后 21 / 63 日相对收益
    fig, axes = plt.subplots(1, 2, figsize=(11, 4.2), sharey=False)
    for ax, h in zip(axes, (H1, H2)):
        data = [fwd(rel, lag, h), fwd(rel, lead, h), fwd(rel, allidx, h)]
        bp = ax.boxplot(data, tick_labels=["After lagging", "After leading", "Any day"], widths=0.5, patch_artist=True,
                        medianprops={"color": "#1d1d1f"}, showfliers=False)
        for patch, c in zip(bp["boxes"], (ORANGE, BLUE, "#d1d1d6")):
            patch.set_facecolor(c)
            patch.set_alpha(0.55)
            patch.set_edgecolor(c)
        rng = np.random.default_rng(0)
        for j, d in enumerate(data[:2], 1):                     # 事件少，把每个点也画出来
            ax.scatter(rng.normal(j, 0.05, len(d)), d, s=12, color=INK2, alpha=0.7, zorder=3)
        ax.axhline(0, color="#c7c7cc", lw=1)
        ax.set_title(f"Next {h} trading days: SPMO vs SPY (%)")
    save(fig, "reversal_forward_returns.png")


if __name__ == "__main__":
    main()
