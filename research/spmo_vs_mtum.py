"""
spmo_vs_mtum.py —— 两只动量 ETF 为什么差这么多？

SPMO 跟踪 S&P 500 Momentum Index，MTUM 跟踪 MSCI USA Momentum SR Variant Index。
这里比较两者自 2016 年以来的表现：累计收益、按日历年的收益、滚动一年的差距，以及集中度。
规则差异（选股池、信号、上限、换仓时点）写在 notes 里。
"""
import json
import os

import numpy as np
import pandas as pd

from common import BLUE, GREY, HERE, INK2, ORANGE, closes, plt, save

START = "2016-01-01"


def cagr(s):
    yrs = (s.index[-1] - s.index[0]).days / 365.25
    return (s.iloc[-1] / s.iloc[0]) ** (1 / yrs) - 1


def mdd(s):
    return (s / s.cummax() - 1).min()


def main():
    px = closes(["SPMO", "MTUM", "SPY"], start=START).dropna()
    r = px.pct_change().dropna()
    out = {"period": f"{px.index[0].date()} → {px.index[-1].date()}"}
    for t in px:
        s = px[t]
        out[t] = {"total_return": round((s.iloc[-1] / s.iloc[0] - 1) * 100, 0), "cagr": round(cagr(s) * 100, 1),
                  "vol": round(r[t].std() * np.sqrt(252) * 100, 1), "max_drawdown": round(mdd(s) * 100, 1)}
    yr = px.resample("YE").last()
    yr = pd.concat([px.iloc[[0]], yr]).pct_change().dropna() * 100
    yr.index = yr.index.year
    out["calendar"] = {int(y): {t: round(v, 1) for t, v in row.items()} for y, row in yr.iterrows()}
    out["spmo_wins_years"] = int((yr["SPMO"] > yr["MTUM"]).sum())
    out["years"] = len(yr)
    roll = (px / px.shift(252) - 1) * 100
    diff = (roll["SPMO"] - roll["MTUM"]).dropna()
    out["rolling_1y_gap"] = {"share_spmo_ahead": round((diff > 0).mean() * 100, 0), "median": round(diff.median(), 1),
                             "max": round(diff.max(), 1), "min": round(diff.min(), 1)}
    rel = r[["SPMO", "MTUM"]].sub(r["SPY"], axis=0)
    out["corr_daily"] = round(r["SPMO"].corr(r["MTUM"]), 2)
    out["beta_vs_spy"] = {t: round(r[t].cov(r["SPY"]) / r["SPY"].var(), 2) for t in ("SPMO", "MTUM")}
    print(json.dumps(out, indent=1))
    json.dump(out, open(os.path.join(HERE, "spmo_vs_mtum.json"), "w"), indent=1)

    # 图 1：$1 增长
    fig, ax = plt.subplots(figsize=(11, 4.4))
    for t, c, lw in (("SPMO", BLUE, 2.2), ("MTUM", ORANGE, 1.8), ("SPY", INK2, 1.4)):
        s = px[t] / px[t].iloc[0]
        ax.plot(s.index, s.values, color=c, lw=lw, label=f"{t}  ${s.iloc[-1]:.2f}  ({out[t]['cagr']:.1f}% a year)")
    ax.set_yscale("log")
    ax.set_yticks([1, 2, 3, 4, 6])
    ax.set_yticklabels(["$1", "$2", "$3", "$4", "$6"])
    ax.set_title(f"Growth of $1 since Jan 2016 (log scale, total return)")
    ax.legend(loc="upper left", fontsize=9.5)
    save(fig, "mtum_growth.png")

    # 图 2：日历年收益
    fig, ax = plt.subplots(figsize=(11, 4))
    x = np.arange(len(yr))
    ax.bar(x - 0.2, yr["SPMO"], 0.4, color=BLUE, label="SPMO")
    ax.bar(x + 0.2, yr["MTUM"], 0.4, color=ORANGE, label="MTUM")
    for i, (a, b) in enumerate(zip(yr["SPMO"], yr["MTUM"])):
        ax.text(i, max(a, b, 0) + 1.5, f"{a - b:+.0f}", ha="center", fontsize=8.5, color=INK2)
    ax.axhline(0, color="#c7c7cc", lw=1)
    ax.set_xticks(x)
    ax.set_xticklabels([str(y) + ("*" if y == yr.index[-1] else "") for y in yr.index])
    ax.set_title("Calendar-year total return (%); number above = SPMO minus MTUM (pp)   * year to date")
    ax.legend(loc="upper left", fontsize=9.5)
    save(fig, "mtum_calendar.png")


if __name__ == "__main__":
    main()
