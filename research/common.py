"""
common.py —— 研究脚本共用：下载价格、统一的图表风格（与监控页同一套颜色）。
"""
import os
import warnings

warnings.filterwarnings("ignore")

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import pandas as pd
import yfinance as yf

HERE = os.path.dirname(os.path.abspath(__file__))
IMG = os.path.join(HERE, "img")
ROOT = os.path.dirname(HERE)
os.makedirs(IMG, exist_ok=True)

BLUE, ORANGE, GREY, GREEN, RED, INK, INK2, GRID = "#007aff", "#ff9500", "#8e8e93", "#34c759", "#ff3b30", "#1d1d1f", "#6e6e73", "#ececf0"

plt.rcParams.update({
    "font.family": ["Helvetica Neue", "Arial", "DejaVu Sans"],
    "font.size": 11, "axes.titlesize": 14, "axes.titleweight": "bold", "axes.titlelocation": "left",
    "axes.edgecolor": "#d2d2d7", "axes.labelcolor": INK2, "xtick.color": INK2, "ytick.color": INK2,
    "axes.spines.top": False, "axes.spines.right": False, "axes.grid": True, "grid.color": GRID, "grid.linewidth": 0.8,
    "figure.facecolor": "white", "axes.facecolor": "white", "legend.frameon": False, "savefig.dpi": 200,
})


def closes(tickers, start=None, period=None):
    """复权收盘价（拆股、分红已调整），列 = 代码"""
    kw = {"start": start} if start else {"period": period or "max"}
    raw = yf.download(tickers, interval="1d", auto_adjust=True, progress=False, threads=True, **kw)
    px = raw["Close"] if isinstance(raw.columns, pd.MultiIndex) else raw[["Close"]].rename(columns={"Close": tickers[0]})
    return px.dropna(how="all")


def save(fig, name):
    path = os.path.join(IMG, name)
    fig.savefig(path, bbox_inches="tight")
    plt.close(fig)
    print("  图表：", os.path.relpath(path, ROOT))
    return path


def holdings():
    """当前持仓名单（代码 → 权重 %），沿用监控页的读取逻辑"""
    import sys
    sys.path.insert(0, ROOT)
    import data
    rows, meta = data.load_holdings()
    return {r["t"]: r["w"] for r in rows}, meta
